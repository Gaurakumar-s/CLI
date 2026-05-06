/**
 * loop.js
 * -------
 * The agent loop. Given a user instruction, it iteratively:
 *
 *   1. THINKS    — uses the planner to decide what to do
 *   2. EXECUTES  — runs each step through the executor
 *   3. OBSERVES  — captures the result of each step
 *   4. UPDATES   — appends actions to memory
 *   5. RE-EVALUATES — if the validation step failed, plans again
 *
 * The full pipeline a URL request flows through:
 *
 *   USER REQUEST
 *     ↓
 *   WEBSITE FETCH      (src/tools/fetchWebsite.js)
 *     ↓
 *   DOM ANALYSIS       (cheerio inside fetchWebsite)
 *     ↓
 *   DESIGN TOKEN       (src/agent/designAnalyzer.js)
 *     ↓
 *   LAYOUT PLAN        (chat() with layoutPlannerMessages)
 *     ↓
 *   SECTION-BY-SECTION HTML/CSS/JS GENERATION
 *     ↓
 *   REFINE DESIGN      (drift check + targeted regen)
 *     ↓
 *   FILE WRITE → PREVIEW
 *
 * The loop terminates when validation passes OR the iteration cap
 * (MAX_AGENT_ITERATIONS) is reached.
 */

const path = require('path');
const fileUtils = require('../utils/fileUtils');
const logger = require('../utils/logger');
const planner = require('./planner');
const executor = require('./executor');
const { extractUrl } = require('../tools/fetchWebsite');

const MAX_ITERATIONS = parseInt(process.env.MAX_AGENT_ITERATIONS || '4', 10);
const OUTPUT_DIR = path.resolve(process.cwd(), process.env.OUTPUT_DIR || 'output');

async function listOutputFiles() {
  const all = await fileUtils.listFiles(OUTPUT_DIR);
  return all.filter(f => /\.(html|css|js)$/i.test(f));
}

async function runAgentLoop(userInstruction, memory) {
  memory.addUserMessage(userInstruction);

  const detectedUrl = extractUrl(userInstruction);
  if (detectedUrl) {
    logger.info(`URL detected — pipeline will fetch ${detectedUrl}.`);
  }

  let success = false;
  let iteration = 0;
  let lastObservation = null;

  while (!success && iteration < MAX_ITERATIONS) {
    iteration = memory.bumpIteration();

    logger.section(`Iteration ${iteration}  ·  Think → Plan → Execute → Observe`);

    /* ─── 1. Think + Plan ─────────────────────────────────────── */
    logger.step('Thinking & planning…');
    const currentFiles = await listOutputFiles();
    const plan = await planner.createPlan({
      userInstruction,
      history: memory.recentConversation(8).map(m => ({ role: m.role, content: m.content })),
      currentFiles,
      hasDesignTokens: !!memory.designTokens,
    });
    memory.setPlan(plan);

    if (plan.thought) logger.thought(`thought: ${plan.thought}`);
    if (plan.goal)    logger.info(`goal:    ${plan.goal}`);
    logger.plain('');
    logger.info(`Plan has ${plan.steps.length} step(s):`);
    plan.steps.forEach((s, i) => logger.plain(`     ${i + 1}. [${s.type}] ${s.description}`));
    logger.plain('');

    /* ─── 2. Execute each step  + observe ─────────────────────── */
    let stepIdx = 0;
    for (const step of plan.steps) {
      stepIdx += 1;
      logger.step(`Step ${stepIdx}/${plan.steps.length}: ${step.description}`);
      const result = await executor.execute(step, { userInstruction, memory });
      memory.recordAction(step, result, !!result.ok);
      lastObservation = result;

      if (!result.ok && step.type !== 'validate') {
        logger.warn(`Step failed: ${result.error || 'unknown error'} — continuing with next step.`);
      }
    }

    /* ─── 3. Re-evaluate after the iteration ─────────────────── */
    const validate = await executor.execute(
      { type: 'validate', description: 'final structural check' },
      { userInstruction, memory }
    );
    memory.recordAction({ type: 'validate', description: 'iteration validation' }, validate, !!validate.ok);

    if (validate.ok) {
      success = true;
      break;
    }

    logger.warn('Validation indicated the site is incomplete — looping back to re-plan.');
  }

  /* ─── 4. Final observation ──────────────────────────────────── */
  logger.section('Done');
  if (success) {
    const p = executor.paths();
    logger.success('Task complete. Files written to:');
    logger.plain(`     • ${p.html}`);
    logger.plain(`     • ${p.css}`);
    logger.plain(`     • ${p.js}`);
    if (memory.sourceUrl) {
      logger.info(`Source of design inspiration: ${memory.sourceUrl}`);
    }
    logger.info('Run `npm run preview` to view the site in your browser.');
  } else {
    logger.error(`Stopping after ${iteration} iteration(s) — validation never fully passed.`);
    logger.info('You can refine with another instruction (e.g. "regenerate the css").');
  }

  const summaryMsg = success
    ? `Generated/updated the site in ${iteration} iteration(s).`
    : `Stopped after ${iteration} iteration(s); some checks did not pass.`;
  memory.addAgentMessage(summaryMsg);

  return { success, iterations: iteration, lastObservation };
}

module.exports = { runAgentLoop };
