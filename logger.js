/**
 * FlowMaster AI - Logger Module
 * Live logging system for tracking automation events.
 */

const FlowLogger = (() => {
  const LOG_TYPES = {
    SUCCESS: 'success',
    FAILURE: 'failure',
    RETRY: 'retry',
    DOWNLOAD: 'download',
    AUTOMATION: 'automation',
    INFO: 'info',
    WARNING: 'warning',
    ERROR: 'error'
  };

  const LOG_ICONS = {
    success: '\u2705',
    failure: '\u274C',
    retry: '\uD83D\uDD04',
    download: '\u2B07\uFE0F',
    automation: '\u2699\uFE0F',
    info: '\u2139\uFE0F',
    warning: '\u26A0\uFE0F',
    error: '\uD83D\uDED1'
  };

  let listeners = [];

  /**
   * Add a log entry
   */
  async function log(type, message, data = {}) {
    const entry = {
      type,
      message,
      data,
      icon: LOG_ICONS[type] || LOG_ICONS.info,
      timestamp: Date.now()
    };

    if (typeof FlowStorage !== 'undefined') {
      await FlowStorage.addLog(entry);
    }

    listeners.forEach(cb => cb(entry));

    const consoleMethod = type === 'error' || type === 'failure' ? 'error' :
                          type === 'warning' ? 'warn' : 'log';
    console[consoleMethod](`[FlowMaster ${type.toUpperCase()}]`, message, data);

    return entry;
  }

  function success(message, data) { return log(LOG_TYPES.SUCCESS, message, data); }
  function failure(message, data) { return log(LOG_TYPES.FAILURE, message, data); }
  function retry(message, data) { return log(LOG_TYPES.RETRY, message, data); }
  function download(message, data) { return log(LOG_TYPES.DOWNLOAD, message, data); }
  function automation(message, data) { return log(LOG_TYPES.AUTOMATION, message, data); }
  function info(message, data) { return log(LOG_TYPES.INFO, message, data); }
  function warning(message, data) { return log(LOG_TYPES.WARNING, message, data); }
  function error(message, data) { return log(LOG_TYPES.ERROR, message, data); }

  /**
   * Subscribe to log events
   */
  function subscribe(callback) {
    listeners.push(callback);
    return () => {
      listeners = listeners.filter(cb => cb !== callback);
    };
  }

  /**
   * Get formatted log entry HTML
   */
  function formatLogEntry(entry) {
    const time = new Date(entry.timestamp).toLocaleTimeString();
    const typeColors = {
      success: 'text-green-400',
      failure: 'text-red-400',
      retry: 'text-orange-400',
      download: 'text-blue-400',
      automation: 'text-purple-400',
      info: 'text-gray-400',
      warning: 'text-yellow-400',
      error: 'text-red-500'
    };
    const color = typeColors[entry.type] || 'text-gray-400';

    return `
      <div class="log-entry flex items-start gap-2 p-2 rounded-lg bg-white/5 hover:bg-white/10 transition-colors text-sm">
        <span class="log-icon text-base shrink-0">${entry.icon}</span>
        <div class="flex-1 min-w-0">
          <div class="flex items-center gap-2">
            <span class="font-medium ${color} uppercase text-xs">${entry.type}</span>
            <span class="text-gray-500 text-xs">${time}</span>
          </div>
          <p class="text-gray-300 mt-0.5 break-words">${entry.message}</p>
        </div>
      </div>
    `;
  }

  return {
    LOG_TYPES,
    log,
    success,
    failure,
    retry,
    download,
    automation,
    info,
    warning,
    error,
    subscribe,
    formatLogEntry
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = FlowLogger;
}
