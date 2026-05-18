/**
 * FlowMaster AI - Storage Module
 * Handles all Chrome Storage API interactions for persistent data.
 */

const FlowStorage = (() => {
  const KEYS = {
    SETTINGS: 'fm_settings',
    QUEUE: 'fm_queue',
    HISTORY: 'fm_history',
    DOWNLOADS: 'fm_downloads',
    LOGS: 'fm_logs',
    STATS: 'fm_stats'
  };

  const DEFAULT_SETTINGS = {
    general: {
      defaultMode: 'text-to-video',
      aspectRatio: '16:9',
      promptDelay: 3000,
      concurrentPrompts: 1,
      outputsPerPrompt: 1,
      retryCount: 3,
      videoDuration: '8s',
      videoModel: 'veo-3.1-fast'
    },
    download: {
      autoDownload: true,
      videoQuality: 'highest',
      imageQuality: '2k',
      folderOrganization: true,
      downloadFolder: 'FlowMaster'
    },
    advanced: {
      humanLikeDelays: true,
      autoRetry: true,
      mutationSensitivity: 'medium',
      zoomAdjustment: 100,
      autoScrolling: true,
      retryInterval: 30000
    }
  };

  /**
   * Get data from chrome.storage.local
   */
  async function get(key) {
    return new Promise((resolve) => {
      chrome.storage.local.get([key], (result) => {
        resolve(result[key] || null);
      });
    });
  }

  /**
   * Set data in chrome.storage.local
   */
  async function set(key, value) {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [key]: value }, () => {
        resolve(true);
      });
    });
  }

  /**
   * Remove data from chrome.storage.local
   */
  async function remove(key) {
    return new Promise((resolve) => {
      chrome.storage.local.remove([key], () => {
        resolve(true);
      });
    });
  }

  /**
   * Get all settings, merging with defaults
   */
  async function getSettings() {
    const stored = await get(KEYS.SETTINGS);
    if (!stored) {
      await set(KEYS.SETTINGS, DEFAULT_SETTINGS);
      return { ...DEFAULT_SETTINGS };
    }
    return {
      general: { ...DEFAULT_SETTINGS.general, ...stored.general },
      download: { ...DEFAULT_SETTINGS.download, ...stored.download },
      advanced: { ...DEFAULT_SETTINGS.advanced, ...stored.advanced }
    };
  }

  /**
   * Save settings
   */
  async function saveSettings(settings) {
    return set(KEYS.SETTINGS, settings);
  }

  /**
   * Get queue items
   */
  async function getQueue() {
    const queue = await get(KEYS.QUEUE);
    return queue || [];
  }

  /**
   * Save queue items
   */
  async function saveQueue(queue) {
    return set(KEYS.QUEUE, queue);
  }

  /**
   * Add item to queue
   */
  async function addToQueue(item) {
    const queue = await getQueue();
    const queueItem = {
      id: generateId(),
      status: 'pending',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      retryCount: 0,
      progress: 0,
      error: null,
      output: null,
      ...item
    };
    queue.push(queueItem);
    await saveQueue(queue);
    return queueItem;
  }

  /**
   * Update a queue item by id
   */
  async function updateQueueItem(id, updates) {
    const queue = await getQueue();
    const index = queue.findIndex(item => item.id === id);
    if (index !== -1) {
      queue[index] = { ...queue[index], ...updates, updatedAt: Date.now() };
      await saveQueue(queue);
      return queue[index];
    }
    return null;
  }

  /**
   * Remove a queue item by id
   */
  async function removeQueueItem(id) {
    const queue = await getQueue();
    const filtered = queue.filter(item => item.id !== id);
    await saveQueue(filtered);
    return true;
  }

  /**
   * Clear completed queue items
   */
  async function clearCompletedQueue() {
    const queue = await getQueue();
    const filtered = queue.filter(item => item.status !== 'completed');
    await saveQueue(filtered);
    return true;
  }

  /**
   * Get download history
   */
  async function getDownloads() {
    const downloads = await get(KEYS.DOWNLOADS);
    return downloads || [];
  }

  /**
   * Add download record
   */
  async function addDownload(download) {
    const downloads = await getDownloads();
    downloads.unshift({
      id: generateId(),
      downloadedAt: Date.now(),
      ...download
    });
    if (downloads.length > 500) downloads.length = 500;
    await set(KEYS.DOWNLOADS, downloads);
    return downloads[0];
  }

  /**
   * Get logs
   */
  async function getLogs() {
    const logs = await get(KEYS.LOGS);
    return logs || [];
  }

  /**
   * Add log entry
   */
  async function addLog(log) {
    const logs = await getLogs();
    logs.unshift({
      id: generateId(),
      timestamp: Date.now(),
      ...log
    });
    if (logs.length > 1000) logs.length = 1000;
    await set(KEYS.LOGS, logs);
    return logs[0];
  }

  /**
   * Clear all logs
   */
  async function clearLogs() {
    return set(KEYS.LOGS, []);
  }

  /**
   * Get stats
   */
  async function getStats() {
    const stats = await get(KEYS.STATS);
    return stats || {
      totalGenerated: 0,
      totalDownloaded: 0,
      totalFailed: 0,
      totalRetries: 0,
      videosGenerated: 0,
      imagesGenerated: 0,
      sessionStart: Date.now()
    };
  }

  /**
   * Update stats
   */
  async function updateStats(updates) {
    const stats = await getStats();
    const newStats = { ...stats };
    for (const [key, value] of Object.entries(updates)) {
      if (typeof value === 'number' && typeof newStats[key] === 'number') {
        newStats[key] += value;
      } else {
        newStats[key] = value;
      }
    }
    return set(KEYS.STATS, newStats);
  }

  /**
   * Reset all data
   */
  async function resetAll() {
    await remove(KEYS.QUEUE);
    await remove(KEYS.HISTORY);
    await remove(KEYS.DOWNLOADS);
    await remove(KEYS.LOGS);
    await remove(KEYS.STATS);
    await set(KEYS.SETTINGS, DEFAULT_SETTINGS);
    return true;
  }

  /**
   * Generate unique ID
   */
  function generateId() {
    return 'fm_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 9);
  }

  /**
   * Export all data
   */
  async function exportData() {
    const settings = await getSettings();
    const queue = await getQueue();
    const downloads = await getDownloads();
    const logs = await getLogs();
    const stats = await getStats();
    return { settings, queue, downloads, logs, stats, exportedAt: Date.now() };
  }

  /**
   * Import data
   */
  async function importData(data) {
    if (data.settings) await saveSettings(data.settings);
    if (data.queue) await saveQueue(data.queue);
    if (data.downloads) await set(KEYS.DOWNLOADS, data.downloads);
    if (data.logs) await set(KEYS.LOGS, data.logs);
    return true;
  }

  return {
    KEYS,
    DEFAULT_SETTINGS,
    get,
    set,
    remove,
    getSettings,
    saveSettings,
    getQueue,
    saveQueue,
    addToQueue,
    updateQueueItem,
    removeQueueItem,
    clearCompletedQueue,
    getDownloads,
    addDownload,
    getLogs,
    addLog,
    clearLogs,
    getStats,
    updateStats,
    resetAll,
    generateId,
    exportData,
    importData
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = FlowStorage;
}
