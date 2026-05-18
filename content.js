/**
 * FlowMaster AI - Content Script
 * Injected into Google Flow pages. Handles communication between
 * the popup/background and the page automation engine.
 */

(function () {
  'use strict';

  let initialized = false;
  let automationReady = false;

  /**
   * Initialize the content script
   */
  async function init() {
    if (initialized) return;
    initialized = true;

    if (typeof FlowAutomation !== 'undefined') {
      await FlowAutomation.init();
      automationReady = true;
    }

    injectStatusIndicator();
    setupMessageListener();
    monitorPageState();

    FlowLogger.info('Content script loaded on Google Flow page');

    chrome.runtime.sendMessage({
      action: 'contentScriptReady',
      url: window.location.href
    });
  }

  /**
   * Inject a small status indicator into the page corner
   */
  function injectStatusIndicator() {
    const indicator = document.createElement('div');
    indicator.id = 'fm-status-indicator';
    indicator.style.cssText = `
      position: fixed;
      bottom: 16px;
      right: 16px;
      z-index: 99999;
      background: linear-gradient(135deg, #6366f1, #8b5cf6);
      color: white;
      padding: 8px 14px;
      border-radius: 24px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      font-size: 12px;
      font-weight: 600;
      box-shadow: 0 4px 15px rgba(99, 102, 241, 0.4);
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 6px;
      transition: all 0.3s ease;
      opacity: 0.9;
    `;
    indicator.innerHTML = `
      <span style="width:8px;height:8px;border-radius:50%;background:#4ade80;display:inline-block;"></span>
      FlowMaster Active
    `;

    indicator.addEventListener('mouseenter', () => {
      indicator.style.opacity = '1';
      indicator.style.transform = 'scale(1.05)';
    });
    indicator.addEventListener('mouseleave', () => {
      indicator.style.opacity = '0.9';
      indicator.style.transform = 'scale(1)';
    });

    document.body.appendChild(indicator);
  }

  /**
   * Update status indicator
   */
  function updateIndicator(status, text) {
    const indicator = document.getElementById('fm-status-indicator');
    if (!indicator) return;

    const colors = {
      active: '#4ade80',
      running: '#3b82f6',
      error: '#ef4444',
      paused: '#f59e0b',
      idle: '#6b7280'
    };

    const dot = indicator.querySelector('span');
    if (dot) dot.style.background = colors[status] || colors.idle;
    indicator.lastChild.textContent = ` ${text || 'FlowMaster Active'}`;

    if (status === 'running') {
      indicator.style.background = 'linear-gradient(135deg, #3b82f6, #6366f1)';
    } else if (status === 'error') {
      indicator.style.background = 'linear-gradient(135deg, #ef4444, #dc2626)';
    } else {
      indicator.style.background = 'linear-gradient(135deg, #6366f1, #8b5cf6)';
    }
  }

  /**
   * Set up message listener for popup/background communication
   */
  function setupMessageListener() {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      handleMessage(message).then(response => {
        sendResponse(response);
      }).catch(err => {
        sendResponse({ success: false, error: err.message });
      });
      return true;
    });
  }

  /**
   * Handle incoming messages
   */
  async function handleMessage(message) {
    switch (message.action) {
      case 'executeTask':
        return await executeTask(message.task);

      case 'getPageStatus':
        return getPageStatus();

      case 'stopAutomation':
        if (automationReady) FlowAutomation.stopAutomation();
        updateIndicator('idle', 'FlowMaster Idle');
        return { success: true };

      case 'ping':
        return { success: true, status: 'alive', automationReady };

      case 'checkReady':
        return { success: true, ready: automationReady };

      default:
        return { success: false, error: `Unknown action: ${message.action}` };
    }
  }

  /**
   * Execute a task via the automation engine
   */
  async function executeTask(task) {
    if (!automationReady) {
      return { success: false, error: 'Automation engine not ready' };
    }

    updateIndicator('running', `Processing: ${task.type}`);

    try {
      let result;

      switch (task.type) {
        case 'text-to-video':
          result = await FlowAutomation.executeTextToVideo(task);
          break;
        case 'text-to-image':
          result = await FlowAutomation.executeTextToImage(task);
          break;
        case 'image-to-video':
          result = await FlowAutomation.executeImageToVideo(task);
          break;
        case 'image-to-image':
          result = await FlowAutomation.executeImageToImage(task);
          break;
        case 'components-to-video':
          result = await FlowAutomation.executeComponentsToVideo(task);
          break;
        default:
          throw new Error(`Unknown task type: ${task.type}`);
      }

      updateIndicator('active', 'Task Completed');
      return { success: true, output: result?.output || null };
    } catch (err) {
      updateIndicator('error', `Error: ${err.message}`);
      FlowLogger.failure(`Task execution failed: ${err.message}`, { taskId: task.id });
      return { success: false, error: err.message };
    }
  }

  /**
   * Get current page status
   */
  function getPageStatus() {
    const hasPromptInput = !!FlowAutomation?.findElement(FlowAutomation.SELECTORS.promptInput);
    const hasCreateButton = !!FlowAutomation?.findCreateButton();
    const errors = FlowUtils.detectErrors();

    return {
      success: true,
      url: window.location.href,
      isFlowPage: FlowUtils.isGoogleFlowPage(),
      hasPromptInput,
      hasCreateButton,
      hasErrors: errors.found,
      errorMessage: errors.message,
      automationStatus: FlowAutomation?.getStatus() || { isAutomating: false }
    };
  }

  /**
   * Monitor page state changes
   */
  function monitorPageState() {
    const pageObserver = new MutationObserver(
      FlowUtils.throttle(() => {
        const errors = FlowUtils.detectErrors();
        if (errors.found) {
          chrome.runtime.sendMessage({
            action: 'pageError',
            error: errors.message,
            url: window.location.href
          });
        }
      }, 2000)
    );

    pageObserver.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true
    });

    window.addEventListener('beforeunload', () => {
      chrome.runtime.sendMessage({
        action: 'pageUnloading',
        url: window.location.href
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
