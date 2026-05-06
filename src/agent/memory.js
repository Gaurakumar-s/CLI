/**
 * memory.js
 * ---------
 * In-memory store for everything the agent needs to remember within a
 * single CLI session:
 *
 *   - the running conversation (user ↔ agent)
 *   - actions the executor has performed (with their observations)
 *   - the latest plan
 *
 * It's intentionally simple — we never persist across runs because the
 * source of truth for "what the website looks like" is the output/
 * directory itself, and we re-read those files when needed.
 */

class AgentMemory {
  constructor() {
    this.conversation = []; // [{role, content, ts}]
    this.actions = [];      // [{step, result, ok, ts}]
    this.lastPlan = null;
    this.iterations = 0;

    // Real-website understanding state.
    this.siteSnapshot = null;  // output of fetchWebsite()
    this.designTokens = null;  // output of analyzeDesign()
    this.layoutPlan   = null;  // string from layout planner
    this.sourceUrl    = null;  // last URL the user asked us to clone
  }

  /* ─── conversation ─────────────────────────────────────────────── */
  addUserMessage(content) {
    this.conversation.push({ role: 'user', content, ts: Date.now() });
  }

  addAgentMessage(content) {
    this.conversation.push({ role: 'agent', content, ts: Date.now() });
  }

  recentConversation(limit = 10) {
    return this.conversation.slice(-limit);
  }

  /* ─── actions / observations ───────────────────────────────────── */
  recordAction(step, result, ok = true) {
    this.actions.push({ step, result, ok, ts: Date.now() });
  }

  lastNActions(n = 5) {
    return this.actions.slice(-n);
  }

  /* ─── plan ─────────────────────────────────────────────────────── */
  setPlan(plan) {
    this.lastPlan = plan;
  }

  /* ─── website understanding state ─────────────────────────────── */
  setSiteSnapshot(snapshot) {
    this.siteSnapshot = snapshot;
    if (snapshot?.url) this.sourceUrl = snapshot.url;
  }
  setDesignTokens(tokens) { this.designTokens = tokens; }
  setLayoutPlan(plan)     { this.layoutPlan = plan; }

  /* ─── lifecycle helpers ────────────────────────────────────────── */
  bumpIteration() {
    this.iterations += 1;
    return this.iterations;
  }

  reset() {
    this.conversation = [];
    this.actions = [];
    this.lastPlan = null;
    this.iterations = 0;
    this.siteSnapshot = null;
    this.designTokens = null;
    this.layoutPlan = null;
    this.sourceUrl = null;
  }

  summary() {
    return {
      messages: this.conversation.length,
      actions: this.actions.length,
      iterations: this.iterations,
      hasPlan: !!this.lastPlan,
      sourceUrl: this.sourceUrl,
      hasSnapshot: !!this.siteSnapshot,
      hasDesignTokens: !!this.designTokens,
    };
  }
}

module.exports = { AgentMemory };
