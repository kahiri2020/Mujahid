/**
 * FlowMaster AI - Background Service Worker
 * Handles messaging, downloads, notifications, and queue coordination.
 */

let queueState = {
  isRunning: false,
  isPaused: false,
  currentTaskId: null,
  queue: []
};

/**
 * Open side panel when extension icon is clicked
 */
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

/**
 * Service worker install event
 */
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    chrome.storage.local.set({
      fm_settings: {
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
      },
      fm_queue: [],
      fm_downloads: [],
      fm_logs: [],
      fm_stats: {
        totalGenerated: 0,
        totalDownloaded: 0,
        totalFailed: 0,
        totalRetries: 0,
        videosGenerated: 0,
        imagesGenerated: 0,
        sessionStart: Date.now()
      }
    });

    console.log('[FlowMaster] Extension installed successfully');
  }
});

/**
 * Message handler for popup and content script communication
 */
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleMessage(message, sender).then(response => {
    sendResponse(response);
  }).catch(err => {
    console.error('[FlowMaster] Message handler error:', err);
    sendResponse({ success: false, error: err.message });
  });
  return true;
});

/**
 * Route messages to appropriate handlers
 */
async function handleMessage(message, sender) {
  switch (message.action) {
    case 'contentScriptReady':
      console.log('[FlowMaster] Content script ready on:', message.url);
      return { success: true };

    case 'getQueueStatus':
      return await getQueueStatus();

    case 'addToQueue':
      return await addToQueue(message.tasks);

    case 'startQueue':
      return await startQueue();

    case 'pauseQueue':
      return await pauseQueue();

    case 'resumeQueue':
      return await resumeQueue();

    case 'stopQueue':
      return await stopQueue();

    case 'retryTask':
      return await retryTask(message.taskId);

    case 'deleteTask':
      return await deleteTask(message.taskId);

    case 'clearCompleted':
      return await clearCompleted();

    case 'downloadFile':
      return await handleDownload(message);

    case 'taskProgress':
      return await updateTaskProgress(message.taskId, message.progress);

    case 'taskError':
      return await handleTaskError(message.taskId, message.error);

    case 'taskComplete':
      return await handleTaskComplete(message.taskId, message.output);

    case 'getSettings':
      return await getSettings();

    case 'saveSettings':
      return await saveSettings(message.settings);

    case 'resetSettings':
      return await resetSettings();

    case 'getStats':
      return await getStats();

    case 'getLogs':
      return await getLogs();

    case 'clearLogs':
      return await clearLogs();

    case 'getDownloads':
      return await getDownloads();

    case 'clearDownloads':
      return await clearDownloads();

    case 'exportData':
      return await exportData();

    case 'importData':
      return await importData(message.data);

    case 'pageError':
      console.warn('[FlowMaster] Page error:', message.error);
      return { success: true };

    case 'pageUnloading':
      console.log('[FlowMaster] Page unloading:', message.url);
      return { success: true };

    case 'checkFlowTab':
      return await checkFlowTab();

    default:
      return { success: false, error: `Unknown action: ${message.action}` };
  }
}

/**
 * Queue Management Functions
 */

async function getQueueStatus() {
  const result = await chrome.storage.local.get(['fm_queue']);
  const queue = result.fm_queue || [];

  const pending = queue.filter(t => t.status === 'pending').length;
  const running = queue.filter(t => t.status === 'running').length;
  const completed = queue.filter(t => t.status === 'completed').length;
  const failed = queue.filter(t => t.status === 'failed').length;
  const retrying = queue.filter(t => t.status === 'retrying').length;
  const total = queue.length;

  return {
    success: true,
    total,
    pending,
    running,
    completed,
    failed,
    retrying,
    isRunning: queueState.isRunning,
    isPaused: queueState.isPaused,
    currentTaskId: queueState.currentTaskId,
    progress: total > 0 ? Math.round((completed / total) * 100) : 0,
    queue
  };
}

async function addToQueue(tasks) {
  const result = await chrome.storage.local.get(['fm_queue']);
  const queue = result.fm_queue || [];

  const added = [];
  for (const task of tasks) {
    const item = {
      id: 'fm_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 9),
      type: task.type || 'text-to-video',
      prompt: task.prompt || '',
      images: task.images || [],
      settings: task.settings || {},
      status: 'pending',
      progress: 0,
      retryCount: 0,
      error: null,
      output: null,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    queue.push(item);
    added.push(item);
  }

  await chrome.storage.local.set({ fm_queue: queue });
  addLog('info', `${added.length} task(s) added to queue`);

  return { success: true, added, total: queue.length };
}

async function startQueue() {
  queueState.isRunning = true;
  queueState.isPaused = false;
  addLog('automation', 'Queue processing started');
  processNextTask();
  return { success: true };
}

async function pauseQueue() {
  queueState.isPaused = true;
  addLog('info', 'Queue paused');
  return { success: true };
}

async function resumeQueue() {
  if (!queueState.isRunning) {
    return startQueue();
  }
  queueState.isPaused = false;
  addLog('info', 'Queue resumed');
  processNextTask();
  return { success: true };
}

async function stopQueue() {
  queueState.isRunning = false;
  queueState.isPaused = false;
  queueState.currentTaskId = null;

  const result = await chrome.storage.local.get(['fm_queue']);
  const queue = result.fm_queue || [];
  for (const task of queue) {
    if (task.status === 'running' || task.status === 'retrying') {
      task.status = 'pending';
      task.progress = 0;
    }
  }
  await chrome.storage.local.set({ fm_queue: queue });
  addLog('info', 'Queue stopped');

  const tabs = await chrome.tabs.query({ url: 'https://labs.google/*' });
  for (const tab of tabs) {
    try {
      await chrome.tabs.sendMessage(tab.id, { action: 'stopAutomation' });
    } catch (e) { /* tab might not have content script */ }
  }

  return { success: true };
}

async function processNextTask() {
  if (!queueState.isRunning || queueState.isPaused) return;

  const result = await chrome.storage.local.get(['fm_queue']);
  const queue = result.fm_queue || [];
  const nextTask = queue.find(t => t.status === 'pending');

  if (!nextTask) {
    queueState.isRunning = false;
    queueState.currentTaskId = null;
    addLog('success', 'All queue tasks completed');
    showNotification('Queue Complete', 'All tasks have been processed.');
    return;
  }

  queueState.currentTaskId = nextTask.id;
  nextTask.status = 'running';
  nextTask.progress = 0;
  nextTask.startedAt = Date.now();
  nextTask.updatedAt = Date.now();
  await chrome.storage.local.set({ fm_queue: queue });

  try {
    const tabs = await chrome.tabs.query({ url: 'https://labs.google/*' });
    if (tabs.length === 0) {
      throw new Error('Google Flow tab not found. Please open https://labs.google/fx/tools/flow/');
    }

    const tabId = tabs[0].id;
    await chrome.tabs.update(tabId, { active: true });

    await new Promise(resolve => setTimeout(resolve, 1000));

    const response = await chrome.tabs.sendMessage(tabId, {
      action: 'executeTask',
      task: {
        id: nextTask.id,
        type: nextTask.type,
        prompt: nextTask.prompt,
        images: nextTask.images,
        settings: nextTask.settings
      }
    });

    if (response && response.success) {
      await handleTaskComplete(nextTask.id, response.output);
    } else {
      throw new Error(response?.error || 'Task execution failed');
    }
  } catch (err) {
    console.error('[FlowMaster] Task execution error:', err);
    await handleTaskError(nextTask.id, err.message);
  }
}

async function retryTask(taskId) {
  const result = await chrome.storage.local.get(['fm_queue']);
  const queue = result.fm_queue || [];
  const task = queue.find(t => t.id === taskId);

  if (task) {
    task.status = 'pending';
    task.progress = 0;
    task.retryCount = 0;
    task.error = null;
    task.updatedAt = Date.now();
    await chrome.storage.local.set({ fm_queue: queue });
    addLog('retry', `Task ${taskId} queued for retry`);

    if (!queueState.isRunning) {
      await startQueue();
    }
  }
  return { success: true };
}

async function deleteTask(taskId) {
  const result = await chrome.storage.local.get(['fm_queue']);
  let queue = result.fm_queue || [];
  queue = queue.filter(t => t.id !== taskId);
  await chrome.storage.local.set({ fm_queue: queue });
  addLog('info', `Task ${taskId} deleted`);
  return { success: true };
}

async function clearCompleted() {
  const result = await chrome.storage.local.get(['fm_queue']);
  let queue = result.fm_queue || [];
  queue = queue.filter(t => t.status !== 'completed');
  await chrome.storage.local.set({ fm_queue: queue });
  addLog('info', 'Completed tasks cleared');
  return { success: true };
}

async function updateTaskProgress(taskId, progress) {
  const result = await chrome.storage.local.get(['fm_queue']);
  const queue = result.fm_queue || [];
  const task = queue.find(t => t.id === taskId);
  if (task) {
    task.progress = progress;
    task.updatedAt = Date.now();
    await chrome.storage.local.set({ fm_queue: queue });
  }
  return { success: true };
}

async function handleTaskComplete(taskId, output) {
  const result = await chrome.storage.local.get(['fm_queue', 'fm_stats']);
  const queue = result.fm_queue || [];
  const stats = result.fm_stats || {};
  const task = queue.find(t => t.id === taskId);

  if (task) {
    task.status = 'completed';
    task.progress = 100;
    task.output = output;
    task.completedAt = Date.now();
    task.updatedAt = Date.now();

    stats.totalGenerated = (stats.totalGenerated || 0) + 1;
    if (task.type.includes('video')) {
      stats.videosGenerated = (stats.videosGenerated || 0) + 1;
    } else {
      stats.imagesGenerated = (stats.imagesGenerated || 0) + 1;
    }

    await chrome.storage.local.set({ fm_queue: queue, fm_stats: stats });
    addLog('success', `Task completed: ${task.type}`);
    showNotification('Task Completed', `${task.type}: ${task.prompt?.substring(0, 50) || 'No prompt'}...`);
  }

  queueState.currentTaskId = null;

  const settings = await getSettingsInternal();
  const delay = settings?.general?.promptDelay || 3000;
  setTimeout(() => processNextTask(), delay);

  return { success: true };
}

async function handleTaskError(taskId, errorMessage) {
  const result = await chrome.storage.local.get(['fm_queue', 'fm_stats']);
  const queue = result.fm_queue || [];
  const stats = result.fm_stats || {};
  const task = queue.find(t => t.id === taskId);

  if (!task) return { success: false };

  const settings = await getSettingsInternal();
  const maxRetries = settings?.general?.retryCount || 3;
  const autoRetry = settings?.advanced?.autoRetry !== false;
  const retryInterval = settings?.advanced?.retryInterval || 30000;

  const currentRetry = (task.retryCount || 0) + 1;

  if (currentRetry <= maxRetries && autoRetry) {
    task.status = 'retrying';
    task.retryCount = currentRetry;
    task.error = errorMessage;
    task.progress = 0;
    task.updatedAt = Date.now();

    stats.totalRetries = (stats.totalRetries || 0) + 1;
    await chrome.storage.local.set({ fm_queue: queue, fm_stats: stats });

    addLog('retry', `Task retrying (${currentRetry}/${maxRetries}) in ${retryInterval / 1000}s: ${errorMessage}`);

    setTimeout(async () => {
      const r = await chrome.storage.local.get(['fm_queue']);
      const q = r.fm_queue || [];
      const t = q.find(x => x.id === taskId);
      if (t && t.status === 'retrying') {
        t.status = 'pending';
        t.updatedAt = Date.now();
        await chrome.storage.local.set({ fm_queue: q });
        if (queueState.isRunning && !queueState.isPaused) {
          processNextTask();
        }
      }
    }, retryInterval);
  } else {
    task.status = 'failed';
    task.error = errorMessage;
    task.completedAt = Date.now();
    task.updatedAt = Date.now();

    stats.totalFailed = (stats.totalFailed || 0) + 1;
    await chrome.storage.local.set({ fm_queue: queue, fm_stats: stats });

    addLog('failure', `Task failed permanently: ${errorMessage}`);
    showNotification('Task Failed', `${task.type} failed: ${errorMessage}`);

    queueState.currentTaskId = null;
    if (queueState.isRunning && !queueState.isPaused) {
      processNextTask();
    }
  }

  return { success: true };
}

/**
 * Download handler
 */
async function handleDownload(message) {
  try {
    const settings = await getSettingsInternal();
    const baseFolder = settings?.download?.downloadFolder || 'FlowMaster';
    let filename = message.filename || 'download';

    if (settings?.download?.folderOrganization && message.task) {
      const typeFolder = (message.task.type || 'misc').replace(/-/g, '_');
      const dateFolder = new Date().toISOString().split('T')[0];
      filename = `${baseFolder}/${typeFolder}/${dateFolder}/${filename}`;
    } else {
      filename = `${baseFolder}/${filename}`;
    }

    const downloadId = await chrome.downloads.download({
      url: message.url,
      filename,
      saveAs: false,
      conflictAction: 'uniquify'
    });

    const result = await chrome.storage.local.get(['fm_downloads', 'fm_stats']);
    const downloads = result.fm_downloads || [];
    const stats = result.fm_stats || {};

    downloads.unshift({
      id: 'dl_' + Date.now().toString(36),
      downloadId,
      filename,
      url: message.url,
      type: message.task?.type || 'unknown',
      prompt: message.task?.prompt || '',
      downloadedAt: Date.now()
    });
    if (downloads.length > 500) downloads.length = 500;

    stats.totalDownloaded = (stats.totalDownloaded || 0) + 1;
    await chrome.storage.local.set({ fm_downloads: downloads, fm_stats: stats });

    addLog('download', `Downloaded: ${filename}`);
    return { success: true, downloadId };
  } catch (err) {
    addLog('failure', `Download failed: ${err.message}`);
    return { success: false, error: err.message };
  }
}

/**
 * Settings functions
 */
async function getSettingsInternal() {
  const result = await chrome.storage.local.get(['fm_settings']);
  return result.fm_settings || null;
}

async function getSettings() {
  const settings = await getSettingsInternal();
  return { success: true, settings };
}

async function saveSettings(settings) {
  await chrome.storage.local.set({ fm_settings: settings });
  addLog('info', 'Settings saved');
  return { success: true };
}

async function resetSettings() {
  const defaults = {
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
  await chrome.storage.local.set({ fm_settings: defaults });
  addLog('info', 'Settings reset to defaults');
  return { success: true, settings: defaults };
}

/**
 * Stats, logs, downloads getters
 */
async function getStats() {
  const result = await chrome.storage.local.get(['fm_stats']);
  return { success: true, stats: result.fm_stats || {} };
}

async function getLogs() {
  const result = await chrome.storage.local.get(['fm_logs']);
  return { success: true, logs: result.fm_logs || [] };
}

async function clearLogs() {
  await chrome.storage.local.set({ fm_logs: [] });
  return { success: true };
}

async function getDownloads() {
  const result = await chrome.storage.local.get(['fm_downloads']);
  return { success: true, downloads: result.fm_downloads || [] };
}

async function clearDownloads() {
  await chrome.storage.local.set({ fm_downloads: [] });
  return { success: true };
}

async function exportData() {
  const result = await chrome.storage.local.get(null);
  return {
    success: true,
    data: {
      settings: result.fm_settings,
      queue: result.fm_queue,
      downloads: result.fm_downloads,
      logs: result.fm_logs,
      stats: result.fm_stats,
      exportedAt: Date.now()
    }
  };
}

async function importData(data) {
  if (data.settings) await chrome.storage.local.set({ fm_settings: data.settings });
  if (data.queue) await chrome.storage.local.set({ fm_queue: data.queue });
  if (data.downloads) await chrome.storage.local.set({ fm_downloads: data.downloads });
  if (data.logs) await chrome.storage.local.set({ fm_logs: data.logs });
  addLog('info', 'Data imported successfully');
  return { success: true };
}

/**
 * Check if a Google Flow tab is open
 */
async function checkFlowTab() {
  const tabs = await chrome.tabs.query({ url: 'https://labs.google/*' });
  return {
    success: true,
    found: tabs.length > 0,
    tabCount: tabs.length,
    tabs: tabs.map(t => ({ id: t.id, url: t.url, title: t.title }))
  };
}

/**
 * Utility: add log entry
 */
async function addLog(type, message) {
  try {
    const result = await chrome.storage.local.get(['fm_logs']);
    const logs = result.fm_logs || [];
    logs.unshift({
      id: 'log_' + Date.now().toString(36),
      type,
      message,
      timestamp: Date.now()
    });
    if (logs.length > 1000) logs.length = 1000;
    await chrome.storage.local.set({ fm_logs: logs });
  } catch (e) {
    console.error('[FlowMaster] Log error:', e);
  }
}

/**
 * Utility: show Chrome notification
 */
function showNotification(title, message) {
  try {
    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'assets/icons/icon128.png',
      title: `FlowMaster: ${title}`,
      message,
      priority: 1
    });
  } catch (e) {
    console.warn('[FlowMaster] Notification error:', e);
  }
}
