#!/usr/bin/env node
/**
 * src/index.js
 * ------------
 * CLI entry point. Boots the conversational REPL that wires the user
 * up to the agent loop:
 *
 *   USER  ─▶  REPL (this file)
 *               └─▶ AgentLoop  ─▶ Planner ─▶ Executor ─▶ Generators ─▶ output/*
 *                          │
 *                          └── Memory (conversation + actions)
 *
 * Slash commands:
 *   /help     — show help
 *   /history  — print the conversation
 *   /clear    — wipe conversational memory (does not delete files)
 *   /reset    — wipe memory AND delete output/ contents
 *   /status   — show memory summary
 *   /preview  — print the URL once a preview server is running
 *   /exit     — quit
 */

require('dotenv').config();

const path = require('path');
const fs = require('fs/promises');
const inquirer = require('inquirer');

const logger = require('./utils/logger');
const fileUtils = require('./utils/fileUtils');
const { AgentMemory } = require('./agent/memory');
const { runAgentLoop } = require('./agent/loop');
const { describeProvider } = require('./agent/aiClient');

const OUTPUT_DIR = path.resolve(process.cwd(), process.env.OUTPUT_DIR || 'output');

const HELP = `
Slash commands
  /help      Show this help.
  /history   Show the conversation so far.
  /status    Show iteration count, file status, etc.
  /clear     Forget the conversation (keeps generated files).
  /reset     Forget everything AND delete output/ contents.
  /preview   Hint how to view the generated site in a browser.
  /exit      Leave the agent.

Free-text examples
  clone https://www.scaler.com/
  clone the homepage at https://example.com — make it ed-tech themed
  make the hero section more modern
  change the colour palette to dark blue and gold
  add a testimonials section with 4 cards
  regenerate the footer with social media icons
`;

async function showStatus(memory) {
  const sum = memory.summary();
  logger.info(`Iterations so far: ${sum.iterations}`);
  logger.info(`Conversation messages: ${sum.messages}`);
  logger.info(`Recorded actions: ${sum.actions}`);
  const files = await fileUtils.listFiles(OUTPUT_DIR);
  if (files.length) {
    logger.info(`Files in ${OUTPUT_DIR}: ${files.join(', ')}`);
  } else {
    logger.warn(`No files in ${OUTPUT_DIR} yet.`);
  }
}

function showHistory(memory) {
  if (memory.conversation.length === 0) {
    logger.info('Conversation history is empty.');
    return;
  }
  logger.section('Conversation history');
  for (const msg of memory.conversation) {
    if (msg.role === 'user') logger.user(msg.content);
    else                     logger.agent(msg.content);
  }
}

async function resetAll(memory) {
  memory.reset();
  try {
    await fs.rm(OUTPUT_DIR, { recursive: true, force: true });
    logger.success(`Cleared memory and removed ${OUTPUT_DIR}.`);
  } catch (err) {
    logger.error(`Could not remove ${OUTPUT_DIR}: ${err.message}`);
  }
}

async function promptUser() {
  const { input } = await inquirer.prompt([
    {
      type: 'input',
      name: 'input',
      message: logger.chalk.bold.magentaBright('USER ⯈'),
      prefix: '',
    },
  ]);
  return (input || '').trim();
}

async function handleSlashCommand(cmd, memory) {
  const lower = cmd.toLowerCase();
  switch (lower) {
    case '/help':
      logger.plain(HELP);
      return true;
    case '/history':
      showHistory(memory);
      return true;
    case '/status':
      await showStatus(memory);
      return true;
    case '/clear':
      memory.reset();
      logger.success('Conversation memory cleared.');
      return true;
    case '/reset':
      await resetAll(memory);
      return true;
    case '/preview':
      logger.info('Run `npm run preview` in another terminal to open the site at http://localhost:4173/');
      return true;
    case '/exit':
    case '/quit':
      logger.success('Goodbye 👋');
      process.exit(0);
    default:
      logger.warn(`Unknown command "${cmd}". Type /help to see available commands.`);
      return true;
  }
}

function preflightChecks() {
  // Validate that we have at least one usable API key.
  const provider = (process.env.AI_PROVIDER || 'openai').toLowerCase();
  if (provider === 'openai') {
    const k = process.env.OPENAI_API_KEY;
    if (!k || k.includes('your-openai-api-key')) {
      logger.warn('OPENAI_API_KEY is not set in .env — the agent will fall back to its built-in templates.');
      logger.warn('To get LLM-driven generation, edit .env and add your real key, then restart.');
    }
  } else if (provider === 'anthropic') {
    const k = process.env.ANTHROPIC_API_KEY;
    if (!k || k.includes('your-anthropic')) {
      logger.warn('ANTHROPIC_API_KEY is not set — the agent will use built-in fallback templates.');
    }
  }
}

async function main() {
  logger.banner();

  const { provider, model } = describeProvider();
  logger.info(`Provider: ${provider}    Model: ${model}    Output: ${OUTPUT_DIR}`);
  preflightChecks();
  logger.divider();

  const memory = new AgentMemory();

  // graceful Ctrl+C
  process.on('SIGINT', () => {
    logger.plain('');
    logger.success('Goodbye 👋');
    process.exit(0);
  });

  // Conversation loop — this is what makes the CLI conversational.
  // Each iteration of THIS loop is one user turn; inside each turn the
  // *agent* loop in loop.js handles its own multi-step think/plan/execute
  // iteration.
  // eslint-disable-next-line no-constant-condition
  while (true) {
    let input;
    try {
      input = await promptUser();
    } catch (err) {
      // inquirer throws if the user kills the prompt with Ctrl+C
      logger.plain('');
      logger.success('Goodbye 👋');
      process.exit(0);
    }

    if (!input) {
      logger.warn('Empty input — type something or use /help to see commands.');
      continue;
    }

    if (input.startsWith('/')) {
      await handleSlashCommand(input, memory);
      continue;
    }

    try {
      await runAgentLoop(input, memory);
    } catch (err) {
      logger.error(`Agent error: ${err.message}`);
      if (err.stack && process.env.DEBUG) logger.plain(err.stack);
      logger.info('You can try again or type /reset to start over.');
    }
  }
}

main().catch(err => {
  logger.error(`Fatal: ${err.message}`);
  if (err.stack && process.env.DEBUG) logger.plain(err.stack);
  process.exit(1);
});
