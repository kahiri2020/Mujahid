/**
 * FlowMaster AI - Queue Management System
 * Handles task queuing, execution, pausing, resuming, and retry logic.
 */

const FlowQueue = (() => {
  let state = {
    isRunning: false,
    isPaused: false,
    currentTaskId: null,
    processingInterval: null,
    avgTimePerTask: 60000,
    completedTimes: []
  };

  let onStatusChange = null;
  let onTaskUpdate = null;
  let onQueueComplete = null;

  /**
   * Initialize the queue system
   */
  async function init() {
    const queue = await FlowStorage.getQueue();
    const runningTasks = queue.filter(t => t.status === 'running');
    for (const task of runningTasks) {
      await FlowStorage.updateQueueItem(task.id, { status: 'pending', progress: 0 });
    }
    FlowLogger.info('Queue system initialized');
    return queue;
  }

  /**
   * Add tasks to the queue
   */
  async function addTasks(tasks) {
    const added = [];
    for (const task of tasks) {
      const item = await FlowStorage.addToQueue({
        type: task.type || 'text-to-video',
        prompt: task.prompt || '',
        images: task.images || [],
        settings: task.settings || {},
        status: 'pending',
        progress: 0,
        retryCount: 0,
        output: null,
        error: null
      });
      added.push(item);
      FlowLogger.info(`Task added to queue: ${item.type}`, { id: item.id });
    }

    if (onStatusChange) onStatusChange(await getStatus());
    return added;
  }

  /**
   * Start processing the queue
   */
  async function start() {
    if (state.isRunning) {
      FlowLogger.warning('Queue is already running');
      return false;
    }

    state.isRunning = true;
    state.isPaused = false;
    FlowLogger.automation('Queue processing started');

    if (onStatusChange) onStatusChange(await getStatus());

    processNext();
    return true;
  }

  /**
   * Process the next task in the queue
   */
  async function processNext() {
    if (!state.isRunning || state.isPaused) return;

    const queue = await FlowStorage.getQueue();
    const nextTask = queue.find(t => t.status === 'pending');

    if (!nextTask) {
      FlowLogger.success('All queue tasks completed');
      state.isRunning = false;
      state.currentTaskId = null;
      if (onStatusChange) onStatusChange(await getStatus());
      if (onQueueComplete) onQueueComplete();
      return;
    }

    state.currentTaskId = nextTask.id;
    await FlowStorage.updateQueueItem(nextTask.id, {
      status: 'running',
      progress: 0,
      startedAt: Date.now()
    });

    if (onTaskUpdate) onTaskUpdate(nextTask.id, 'running');

    try {
      await executeTask(nextTask);
    } catch (err) {
      FlowLogger.failure(`Task failed: ${err.message}`, { id: nextTask.id });
      await handleTaskFailure(nextTask, err.message);
    }
  }

  /**
   * Execute a single task by sending it to the content script
   */
  async function executeTask(task) {
    FlowLogger.automation(`Executing task: ${task.type}`, { id: task.id, prompt: task.prompt });

    await FlowStorage.updateQueueItem(task.id, { progress: 10 });

    try {
      const tabs = await chrome.tabs.query({ url: 'https://labs.google/*' });

      if (tabs.length === 0) {
        throw new Error('Google Flow tab not found. Please open https://labs.google/fx/tools/flow/');
      }

      const tabId = tabs[0].id;
      await chrome.tabs.update(tabId, { active: true });

      const response = await chrome.tabs.sendMessage(tabId, {
        action: 'executeTask',
        task: {
          id: task.id,
          type: task.type,
          prompt: task.prompt,
          images: task.images,
          settings: task.settings
        }
      });

      if (response && response.success) {
        const taskStartTime = task.startedAt || Date.now();
        const elapsed = Date.now() - taskStartTime;
        state.completedTimes.push(elapsed);
        if (state.completedTimes.length > 20) state.completedTimes.shift();
        state.avgTimePerTask = state.completedTimes.reduce((a, b) => a + b, 0) / state.completedTimes.length;

        await FlowStorage.updateQueueItem(task.id, {
          status: 'completed',
          progress: 100,
          completedAt: Date.now(),
          output: response.output || null
        });

        await FlowStorage.updateStats({ totalGenerated: 1 });
        if (task.type.includes('video')) {
          await FlowStorage.updateStats({ videosGenerated: 1 });
        } else {
          await FlowStorage.updateStats({ imagesGenerated: 1 });
        }

        FlowLogger.success(`Task completed: ${task.type}`, { id: task.id });
        if (onTaskUpdate) onTaskUpdate(task.id, 'completed');
      } else {
        throw new Error(response?.error || 'Task execution failed');
      }
    } catch (err) {
      throw err;
    }

    await FlowUtils.sleep(1000);
    processNext();
  }

  /**
   * Handle task failure with retry logic
   */
  async function handleTaskFailure(task, errorMessage) {
    const settings = await FlowStorage.getSettings();
    const maxRetries = settings.general.retryCount || 3;
    const retryInterval = settings.advanced.retryInterval || 30000;

    const currentRetry = (task.retryCount || 0) + 1;

    if (currentRetry <= maxRetries && settings.advanced.autoRetry) {
      FlowLogger.retry(`Retrying task (${currentRetry}/${maxRetries}) in ${retryInterval / 1000}s`, { id: task.id });

      await FlowStorage.updateQueueItem(task.id, {
        status: 'retrying',
        retryCount: currentRetry,
        error: errorMessage,
        progress: 0
      });
      await FlowStorage.updateStats({ totalRetries: 1 });
      if (onTaskUpdate) onTaskUpdate(task.id, 'retrying');

      setTimeout(async () => {
        await FlowStorage.updateQueueItem(task.id, { status: 'pending' });
        if (state.isRunning && !state.isPaused) {
          processNext();
        }
      }, retryInterval);
    } else {
      await FlowStorage.updateQueueItem(task.id, {
        status: 'failed',
        error: errorMessage,
        completedAt: Date.now()
      });
      await FlowStorage.updateStats({ totalFailed: 1 });
      FlowLogger.failure(`Task permanently failed after ${maxRetries} retries`, { id: task.id });
      if (onTaskUpdate) onTaskUpdate(task.id, 'failed');

      if (state.isRunning && !state.isPaused) {
        processNext();
      }
    }
  }

  /**
   * Pause queue processing
   */
  async function pause() {
    state.isPaused = true;
    FlowLogger.info('Queue paused');
    if (onStatusChange) onStatusChange(await getStatus());
    return true;
  }

  /**
   * Resume queue processing
   */
  async function resume() {
    if (!state.isRunning) {
      return start();
    }
    state.isPaused = false;
    FlowLogger.info('Queue resumed');
    if (onStatusChange) onStatusChange(await getStatus());
    processNext();
    return true;
  }

  /**
   * Stop queue processing entirely
   */
  async function stop() {
    state.isRunning = false;
    state.isPaused = false;
    state.currentTaskId = null;

    const queue = await FlowStorage.getQueue();
    for (const task of queue) {
      if (task.status === 'running' || task.status === 'retrying') {
        await FlowStorage.updateQueueItem(task.id, { status: 'pending', progress: 0 });
      }
    }

    FlowLogger.info('Queue stopped');
    if (onStatusChange) onStatusChange(await getStatus());
    return true;
  }

  /**
   * Retry a specific failed task
   */
  async function retryTask(taskId) {
    await FlowStorage.updateQueueItem(taskId, {
      status: 'pending',
      progress: 0,
      retryCount: 0,
      error: null
    });
    FlowLogger.info('Task queued for retry', { id: taskId });
    if (!state.isRunning) {
      await start();
    }
    return true;
  }

  /**
   * Delete a task from the queue
   */
  async function deleteTask(taskId) {
    await FlowStorage.removeQueueItem(taskId);
    FlowLogger.info('Task deleted', { id: taskId });
    if (onStatusChange) onStatusChange(await getStatus());
    return true;
  }

  /**
   * Clear completed tasks
   */
  async function clearCompleted() {
    await FlowStorage.clearCompletedQueue();
    FlowLogger.info('Completed tasks cleared');
    if (onStatusChange) onStatusChange(await getStatus());
    return true;
  }

  /**
   * Get queue status summary
   */
  async function getStatus() {
    const queue = await FlowStorage.getQueue();
    const pending = queue.filter(t => t.status === 'pending').length;
    const running = queue.filter(t => t.status === 'running').length;
    const completed = queue.filter(t => t.status === 'completed').length;
    const failed = queue.filter(t => t.status === 'failed').length;
    const retrying = queue.filter(t => t.status === 'retrying').length;
    const total = queue.length;

    const estimate = FlowUtils.estimateCompletion(completed, total, state.avgTimePerTask);

    return {
      total,
      pending,
      running,
      completed,
      failed,
      retrying,
      isRunning: state.isRunning,
      isPaused: state.isPaused,
      currentTaskId: state.currentTaskId,
      estimatedCompletion: estimate.estimatedText,
      progress: total > 0 ? Math.round((completed / total) * 100) : 0,
      queue
    };
  }

  /**
   * Register event handlers
   */
  function onStatus(callback) { onStatusChange = callback; }
  function onTask(callback) { onTaskUpdate = callback; }
  function onComplete(callback) { onQueueComplete = callback; }

  /**
   * Update task progress from content script
   */
  async function updateProgress(taskId, progress) {
    await FlowStorage.updateQueueItem(taskId, { progress });
    if (onTaskUpdate) onTaskUpdate(taskId, 'progress', progress);
  }

  return {
    init,
    addTasks,
    start,
    pause,
    resume,
    stop,
    retryTask,
    deleteTask,
    clearCompleted,
    getStatus,
    updateProgress,
    onStatus,
    onTask,
    onComplete,
    processNext,
    handleTaskFailure
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = FlowQueue;
}
