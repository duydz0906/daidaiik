import chalk from 'chalk';

/**
 * Simple timestamped logger.
 * @param {string} level
 * @param {...any} args
 */
function log(level, ...args) {
  const ts = new Date().toISOString();
  console.log(`[${ts}]`, level, ...args);
}

export const logger = {
  info: (...a) => log(chalk.blue('INFO'), ...a),
  warn: (...a) => log(chalk.yellow('WARN'), ...a),
  error: (...a) => log(chalk.red('ERROR'), ...a),
  debug: (...a) => {
    if (process.env.DEBUG) log(chalk.gray('DEBUG'), ...a);
  }
};

export default logger;
