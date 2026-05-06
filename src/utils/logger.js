/**
 * logger.js
 * ---------
 * Centralized terminal output for the CLI agent.
 *
 * Every other module talks to the user through this logger so we can keep
 * a consistent visual language: banners, step indicators, success/error
 * markers, dim "thought" lines, etc. Using one module also means we only
 * import chalk in one place, which makes it easy to swap colour libraries.
 */

const chalk = require('chalk');

const SEPARATOR = '━'.repeat(60);

/** Print the big startup banner. */
function banner() {
  console.log();
  console.log(chalk.cyanBright.bold(SEPARATOR));
  console.log(chalk.bold.magentaBright('   🌌 WEBCRAFT AI  |  Next-Gen Intelligent Web Builder'));
  console.log(chalk.cyanBright.bold(SEPARATOR));
  console.log(chalk.gray('   Type your instruction in natural language.'));
  console.log(chalk.gray('   Examples:'));
  console.log(chalk.cyan('     • clone https://www.scaler.com/'));
  console.log(chalk.cyan('     • clone https://example.com as a light ed-tech site'));
  console.log(chalk.cyan('     • make the hero section more modern'));
  console.log(chalk.cyan('     • add a testimonials section'));
  console.log(chalk.magentaBright('   Commands: /help, /history, /clear, /exit'));
  console.log(chalk.cyanBright.bold(SEPARATOR));
  console.log();
}

function section(title) {
  console.log();
  console.log(chalk.magentaBright('✦ ') + chalk.bold.cyanBright(title));
  console.log(chalk.magentaBright('─'.repeat(Math.min(60, title.length + 4))));
}

function step(label) {
  console.log(chalk.cyan('  ⮞ ') + chalk.whiteBright(label));
}

function thought(text) {
  console.log(chalk.gray('  ✧ ') + chalk.gray.italic(text));
}

function success(text) {
  console.log(chalk.greenBright('  ✔ ') + chalk.whiteBright(text));
}

function warn(text) {
  console.log(chalk.yellowBright('  ⚠ ') + chalk.yellowBright(text));
}

function error(text) {
  console.log(chalk.redBright('  ✖ ') + chalk.redBright(text));
}

function info(text) {
  console.log(chalk.blueBright('  ℹ ') + chalk.whiteBright(text));
}

function user(text) {
  console.log(chalk.bold.magentaBright('USER ⯈ ') + chalk.white(text));
}

function agent(text) {
  console.log(chalk.bold.cyanBright('AGENT ⯈ ') + chalk.white(text));
}

function divider() {
  console.log(chalk.gray('─'.repeat(60)));
}

function plain(text = '') {
  console.log(text);
}

module.exports = {
  banner,
  section,
  step,
  thought,
  success,
  warn,
  error,
  info,
  user,
  agent,
  divider,
  plain,
  chalk,
};
