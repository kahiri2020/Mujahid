/**
 * FlowMaster AI - Automation Engine
 * Core automation logic for interacting with Google Flow AI interface.
 * Uses MutationObserver for dynamic DOM detection.
 */

const FlowAutomation = (() => {
  let observer = null;
  let isAutomating = false;
  let currentTask = null;
  let settings = null;

  const SELECTORS = {
    promptInput: [
      'textarea[aria-label*="prompt" i]',
      'textarea[placeholder*="prompt" i]',
      'textarea[placeholder*="describe" i]',
      'textarea',
      '[contenteditable="true"]',
      'div[role="textbox"]'
    ],
    createButton: [
      'button[aria-label*="create" i]',
      'button[aria-label*="generate" i]',
      'button:has(span:contains("Create"))',
      'button:has(span:contains("Generate"))'
    ],
    loadingIndicator: [
      '[role="progressbar"]',
      '.loading',
      '[class*="spinner"]',
      '[class*="loading"]',
      '[class*="progress"]'
    ],
    errorMessages: [
      '[class*="error"]',
      '[class*="alert"]',
      '[role="alert"]'
    ],
    resultMedia: [
      'video[src]',
      'video source[src]',
      'img[src*="blob:"]',
      'img[src*="generated"]',
      'a[href*="download"]',
      'button[aria-label*="download" i]'
    ],
    uploadInput: [
      'input[type="file"]',
      'input[accept*="image"]'
    ],
    durationSelector: [
      'button[aria-label*="duration" i]',
      '[class*="duration"]',
      'select[name*="duration"]'
    ],
    modelSelector: [
      'button[aria-label*="model" i]',
      '[class*="model"]',
      'select[name*="model"]'
    ],
    aspectRatioSelector: [
      'button[aria-label*="aspect" i]',
      '[class*="aspect"]',
      '[class*="ratio"]'
    ],
    downloadButton: [
      'button[aria-label*="download" i]',
      'a[download]',
      'button:has(svg[class*="download"])',
      '[class*="download"]'
    ]
  };

  /**
   * Initialize the automation engine
   */
  async function init() {
    settings = await FlowStorage.getSettings();
    setupMutationObserver();
    FlowLogger.automation('Automation engine initialized');
    return true;
  }

  /**
   * Set up MutationObserver to watch for DOM changes
   */
  function setupMutationObserver() {
    if (observer) observer.disconnect();

    observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === 'childList') {
          handleDOMChanges(mutation.addedNodes, mutation.removedNodes);
        }
        if (mutation.type === 'attributes') {
          handleAttributeChanges(mutation.target, mutation.attributeName);
        }
      }
    });

    const sensitivity = settings?.advanced?.mutationSensitivity || 'medium';
    const config = {
      childList: true,
      subtree: true,
      attributes: sensitivity !== 'low',
      attributeFilter: sensitivity === 'high'
        ? undefined
        : ['class', 'disabled', 'aria-disabled', 'hidden', 'style', 'src']
    };

    observer.observe(document.body, config);
  }

  /**
   * Handle DOM element additions/removals
   */
  function handleDOMChanges(addedNodes, removedNodes) {
    if (!isAutomating) return;

    for (const node of addedNodes) {
      if (node.nodeType !== Node.ELEMENT_NODE) continue;

      if (isErrorElement(node)) {
        handleDetectedError(node);
      }

      if (isCompletionElement(node)) {
        handleDetectedCompletion(node);
      }
    }
  }

  /**
   * Handle attribute changes on elements
   */
  function handleAttributeChanges(target, attribute) {
    if (!isAutomating) return;

    if (attribute === 'disabled' || attribute === 'aria-disabled') {
      if (target.matches && target.matches('button') && !target.disabled) {
        FlowLogger.automation('Button became enabled', { text: target.textContent?.trim() });
      }
    }
  }

  /**
   * Check if element is an error indicator
   */
  function isErrorElement(node) {
    const text = (node.textContent || '').toLowerCase();
    const errorPatterns = [
      'cannot create',
      'try again later',
      'server overloaded',
      'network failure',
      'something went wrong',
      'error occurred',
      'failed to generate',
      'rate limit',
      'too many requests'
    ];
    return errorPatterns.some(pattern => text.includes(pattern));
  }

  /**
   * Check if element indicates completion
   */
  function isCompletionElement(node) {
    if (node.tagName === 'VIDEO' && node.src) return true;
    if (node.tagName === 'IMG' && node.src && (node.src.startsWith('blob:') || node.src.includes('generated'))) return true;
    const text = (node.textContent || '').toLowerCase();
    return text.includes('download') || text.includes('completed') || text.includes('ready');
  }

  /**
   * Handle detected error during automation
   */
  async function handleDetectedError(node) {
    const errorText = node.textContent.trim();
    FlowLogger.failure(`Error detected on page: ${errorText}`);

    if (currentTask) {
      chrome.runtime.sendMessage({
        action: 'taskError',
        taskId: currentTask.id,
        error: errorText
      });
    }
  }

  /**
   * Handle detected completion during automation
   */
  async function handleDetectedCompletion(node) {
    FlowLogger.success('Generation completed detected');

    if (currentTask) {
      chrome.runtime.sendMessage({
        action: 'taskProgress',
        taskId: currentTask.id,
        progress: 80
      });
    }
  }

  /**
   * Find element using multiple selectors
   */
  function findElement(selectorList) {
    for (const selector of selectorList) {
      try {
        const el = document.querySelector(selector);
        if (el && isVisible(el)) return el;
      } catch (e) {
        continue;
      }
    }
    return null;
  }

  /**
   * Find all elements matching selector list
   */
  function findAllElements(selectorList) {
    const results = [];
    for (const selector of selectorList) {
      try {
        const els = document.querySelectorAll(selector);
        els.forEach(el => {
          if (isVisible(el) && !results.includes(el)) results.push(el);
        });
      } catch (e) {
        continue;
      }
    }
    return results;
  }

  /**
   * Check if element is visible in viewport
   */
  function isVisible(el) {
    if (!el) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  /**
   * Execute a text-to-video task
   */
  async function executeTextToVideo(task) {
    isAutomating = true;
    currentTask = task;
    const humanLike = settings?.advanced?.humanLikeDelays ?? true;

    try {
      FlowLogger.automation('Starting text-to-video generation');

      await selectMode('video');
      await FlowUtils.sleep(1000);

      if (task.settings.model) {
        await selectModel(task.settings.model);
        await FlowUtils.sleep(500);
      }

      if (task.settings.duration) {
        await selectDuration(task.settings.duration);
        await FlowUtils.sleep(500);
      }

      chrome.runtime.sendMessage({
        action: 'taskProgress',
        taskId: task.id,
        progress: 20
      });

      const promptInput = findElement(SELECTORS.promptInput);
      if (!promptInput) throw new Error('Could not find prompt input field');

      if (promptInput.tagName === 'TEXTAREA' || promptInput.tagName === 'INPUT') {
        await FlowUtils.safeType(promptInput, task.prompt, { humanLike });
      } else {
        await FlowUtils.setContentEditable(promptInput, task.prompt, { humanLike });
      }

      await FlowUtils.sleep(500);

      chrome.runtime.sendMessage({
        action: 'taskProgress',
        taskId: task.id,
        progress: 40
      });

      const createBtn = findCreateButton();
      if (!createBtn) throw new Error('Could not find Create/Generate button');

      await FlowUtils.safeClick(createBtn, { humanLike });
      FlowLogger.automation('Create button clicked, waiting for generation...');

      chrome.runtime.sendMessage({
        action: 'taskProgress',
        taskId: task.id,
        progress: 50
      });

      const result = await waitForGeneration(180000);

      chrome.runtime.sendMessage({
        action: 'taskProgress',
        taskId: task.id,
        progress: 90
      });

      if (settings?.download?.autoDownload) {
        await autoDownload(task);
      }

      return { success: true, output: result };
    } catch (err) {
      throw err;
    } finally {
      isAutomating = false;
      currentTask = null;
    }
  }

  /**
   * Execute a text-to-image task
   */
  async function executeTextToImage(task) {
    isAutomating = true;
    currentTask = task;
    const humanLike = settings?.advanced?.humanLikeDelays ?? true;

    try {
      FlowLogger.automation('Starting text-to-image generation');

      await selectMode('image');
      await FlowUtils.sleep(1000);

      if (task.settings.aspectRatio) {
        await selectAspectRatio(task.settings.aspectRatio);
        await FlowUtils.sleep(500);
      }

      chrome.runtime.sendMessage({
        action: 'taskProgress',
        taskId: task.id,
        progress: 20
      });

      const promptInput = findElement(SELECTORS.promptInput);
      if (!promptInput) throw new Error('Could not find prompt input field');

      if (promptInput.tagName === 'TEXTAREA' || promptInput.tagName === 'INPUT') {
        await FlowUtils.safeType(promptInput, task.prompt, { humanLike });
      } else {
        await FlowUtils.setContentEditable(promptInput, task.prompt, { humanLike });
      }

      await FlowUtils.sleep(500);

      chrome.runtime.sendMessage({
        action: 'taskProgress',
        taskId: task.id,
        progress: 40
      });

      const createBtn = findCreateButton();
      if (!createBtn) throw new Error('Could not find Create/Generate button');

      await FlowUtils.safeClick(createBtn, { humanLike });
      FlowLogger.automation('Create button clicked for image generation...');

      chrome.runtime.sendMessage({
        action: 'taskProgress',
        taskId: task.id,
        progress: 50
      });

      const result = await waitForGeneration(120000);

      chrome.runtime.sendMessage({
        action: 'taskProgress',
        taskId: task.id,
        progress: 90
      });

      if (settings?.download?.autoDownload) {
        await autoDownload(task);
      }

      return { success: true, output: result };
    } catch (err) {
      throw err;
    } finally {
      isAutomating = false;
      currentTask = null;
    }
  }

  /**
   * Execute an image-to-video task
   */
  async function executeImageToVideo(task) {
    isAutomating = true;
    currentTask = task;
    const humanLike = settings?.advanced?.humanLikeDelays ?? true;

    try {
      FlowLogger.automation('Starting image-to-video generation');

      await selectMode('video');
      await FlowUtils.sleep(1000);

      if (task.images && task.images.length > 0) {
        await uploadImages(task.images);
        await FlowUtils.sleep(1000);
      }

      chrome.runtime.sendMessage({
        action: 'taskProgress',
        taskId: task.id,
        progress: 20
      });

      if (task.prompt) {
        const promptInput = findElement(SELECTORS.promptInput);
        if (promptInput) {
          if (promptInput.tagName === 'TEXTAREA' || promptInput.tagName === 'INPUT') {
            await FlowUtils.safeType(promptInput, task.prompt, { humanLike });
          } else {
            await FlowUtils.setContentEditable(promptInput, task.prompt, { humanLike });
          }
        }
      }

      await FlowUtils.sleep(500);

      chrome.runtime.sendMessage({
        action: 'taskProgress',
        taskId: task.id,
        progress: 40
      });

      const createBtn = findCreateButton();
      if (!createBtn) throw new Error('Could not find Create/Generate button');

      await FlowUtils.safeClick(createBtn, { humanLike });

      chrome.runtime.sendMessage({
        action: 'taskProgress',
        taskId: task.id,
        progress: 50
      });

      const result = await waitForGeneration(180000);

      chrome.runtime.sendMessage({
        action: 'taskProgress',
        taskId: task.id,
        progress: 90
      });

      if (settings?.download?.autoDownload) {
        await autoDownload(task);
      }

      return { success: true, output: result };
    } catch (err) {
      throw err;
    } finally {
      isAutomating = false;
      currentTask = null;
    }
  }

  /**
   * Execute image-to-image task
   */
  async function executeImageToImage(task) {
    isAutomating = true;
    currentTask = task;
    const humanLike = settings?.advanced?.humanLikeDelays ?? true;

    try {
      FlowLogger.automation('Starting image-to-image generation');

      await selectMode('image');
      await FlowUtils.sleep(1000);

      if (task.images && task.images.length > 0) {
        await uploadImages(task.images);
        await FlowUtils.sleep(1000);
      }

      chrome.runtime.sendMessage({
        action: 'taskProgress',
        taskId: task.id,
        progress: 20
      });

      if (task.prompt) {
        const promptInput = findElement(SELECTORS.promptInput);
        if (promptInput) {
          if (promptInput.tagName === 'TEXTAREA' || promptInput.tagName === 'INPUT') {
            await FlowUtils.safeType(promptInput, task.prompt, { humanLike });
          } else {
            await FlowUtils.setContentEditable(promptInput, task.prompt, { humanLike });
          }
        }
      }

      await FlowUtils.sleep(500);

      chrome.runtime.sendMessage({
        action: 'taskProgress',
        taskId: task.id,
        progress: 40
      });

      const createBtn = findCreateButton();
      if (!createBtn) throw new Error('Could not find Create/Generate button');

      await FlowUtils.safeClick(createBtn, { humanLike });

      chrome.runtime.sendMessage({
        action: 'taskProgress',
        taskId: task.id,
        progress: 50
      });

      const result = await waitForGeneration(120000);

      if (settings?.download?.autoDownload) {
        await autoDownload(task);
      }

      return { success: true, output: result };
    } catch (err) {
      throw err;
    } finally {
      isAutomating = false;
      currentTask = null;
    }
  }

  /**
   * Execute components-to-video task
   */
  async function executeComponentsToVideo(task) {
    isAutomating = true;
    currentTask = task;
    const humanLike = settings?.advanced?.humanLikeDelays ?? true;

    try {
      FlowLogger.automation('Starting components-to-video generation');

      await selectMode('video');
      await FlowUtils.sleep(1000);

      if (task.images && task.images.length > 0) {
        for (let i = 0; i < task.images.length; i++) {
          await uploadImages([task.images[i]]);
          await FlowUtils.sleep(500);
          FlowLogger.automation(`Uploaded component image ${i + 1}/${task.images.length}`);
        }
        await FlowUtils.sleep(1000);
      }

      chrome.runtime.sendMessage({
        action: 'taskProgress',
        taskId: task.id,
        progress: 30
      });

      if (task.prompt) {
        const promptInput = findElement(SELECTORS.promptInput);
        if (promptInput) {
          if (promptInput.tagName === 'TEXTAREA' || promptInput.tagName === 'INPUT') {
            await FlowUtils.safeType(promptInput, task.prompt, { humanLike });
          } else {
            await FlowUtils.setContentEditable(promptInput, task.prompt, { humanLike });
          }
        }
      }

      chrome.runtime.sendMessage({
        action: 'taskProgress',
        taskId: task.id,
        progress: 50
      });

      const createBtn = findCreateButton();
      if (!createBtn) throw new Error('Could not find Create/Generate button');

      await FlowUtils.safeClick(createBtn, { humanLike });

      const result = await waitForGeneration(240000);

      if (settings?.download?.autoDownload) {
        await autoDownload(task);
      }

      return { success: true, output: result };
    } catch (err) {
      throw err;
    } finally {
      isAutomating = false;
      currentTask = null;
    }
  }

  /**
   * Find the Create/Generate button on the page
   */
  function findCreateButton() {
    for (const selector of SELECTORS.createButton) {
      try {
        const el = document.querySelector(selector);
        if (el && isVisible(el) && !el.disabled) return el;
      } catch (e) {
        continue;
      }
    }

    const buttonTexts = ['create', 'generate', 'submit', 'go', 'make'];
    for (const text of buttonTexts) {
      const btn = FlowUtils.findButton(text);
      if (btn && !btn.disabled) return btn;
    }

    return null;
  }

  /**
   * Select mode (video/image) on the Google Flow page
   */
  async function selectMode(mode) {
    const modeButton = FlowUtils.findButton(mode);
    if (modeButton) {
      await FlowUtils.safeClick(modeButton);
      FlowLogger.automation(`Selected mode: ${mode}`);
    }
  }

  /**
   * Select video model
   */
  async function selectModel(model) {
    const modelBtn = findElement(SELECTORS.modelSelector);
    if (modelBtn) {
      await FlowUtils.safeClick(modelBtn);
      await FlowUtils.sleep(300);
      const option = FlowUtils.findButton(model);
      if (option) {
        await FlowUtils.safeClick(option);
        FlowLogger.automation(`Selected model: ${model}`);
      }
    }
  }

  /**
   * Select video duration
   */
  async function selectDuration(duration) {
    const durationBtn = findElement(SELECTORS.durationSelector);
    if (durationBtn) {
      await FlowUtils.safeClick(durationBtn);
      await FlowUtils.sleep(300);
      const option = FlowUtils.findButton(duration);
      if (option) {
        await FlowUtils.safeClick(option);
        FlowLogger.automation(`Selected duration: ${duration}`);
      }
    }
  }

  /**
   * Select aspect ratio
   */
  async function selectAspectRatio(ratio) {
    const ratioBtn = findElement(SELECTORS.aspectRatioSelector);
    if (ratioBtn) {
      await FlowUtils.safeClick(ratioBtn);
      await FlowUtils.sleep(300);
      const option = FlowUtils.findButton(ratio);
      if (option) {
        await FlowUtils.safeClick(option);
        FlowLogger.automation(`Selected aspect ratio: ${ratio}`);
      }
    }
  }

  /**
   * Upload images via file input
   */
  async function uploadImages(imageDataUrls) {
    const uploadInputs = findAllElements(SELECTORS.uploadInput);

    if (uploadInputs.length === 0) {
      const uploadBtn = FlowUtils.findButton('upload');
      if (uploadBtn) {
        await FlowUtils.safeClick(uploadBtn);
        await FlowUtils.sleep(500);
      }
    }

    const fileInput = findElement(SELECTORS.uploadInput);
    if (!fileInput) {
      FlowLogger.warning('Could not find file upload input');
      return false;
    }

    for (const dataUrl of imageDataUrls) {
      const blob = dataURLtoBlob(dataUrl);
      const file = new File([blob], 'image.png', { type: 'image/png' });
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(file);
      fileInput.files = dataTransfer.files;
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));
      await FlowUtils.sleep(500);
    }

    FlowLogger.automation(`Uploaded ${imageDataUrls.length} image(s)`);
    return true;
  }

  /**
   * Convert data URL to Blob
   */
  function dataURLtoBlob(dataUrl) {
    const parts = dataUrl.split(',');
    const mime = parts[0].match(/:(.*?);/)[1];
    const bstr = atob(parts[1]);
    const u8arr = new Uint8Array(bstr.length);
    for (let i = 0; i < bstr.length; i++) {
      u8arr[i] = bstr.charCodeAt(i);
    }
    return new Blob([u8arr], { type: mime });
  }

  /**
   * Wait for generation to complete
   */
  async function waitForGeneration(timeout = 180000) {
    const startTime = Date.now();
    let lastProgress = 50;

    return new Promise((resolve, reject) => {
      const checkInterval = setInterval(async () => {
        const elapsed = Date.now() - startTime;

        if (elapsed > timeout) {
          clearInterval(checkInterval);
          reject(new Error('Generation timed out'));
          return;
        }

        const errorCheck = FlowUtils.detectErrors();
        if (errorCheck.found) {
          clearInterval(checkInterval);
          reject(new Error(`Generation error: ${errorCheck.message}`));
          return;
        }

        const loadingEls = findAllElements(SELECTORS.loadingIndicator);
        const hasLoading = loadingEls.length > 0;

        if (!hasLoading && elapsed > 5000) {
          const resultEls = findAllElements(SELECTORS.resultMedia);
          if (resultEls.length > 0) {
            clearInterval(checkInterval);
            FlowLogger.success('Generation completed');

            const output = extractResults(resultEls);
            resolve(output);
            return;
          }
        }

        const progressIncrement = Math.min((elapsed / timeout) * 30, 30);
        const newProgress = Math.min(50 + progressIncrement, 80);
        if (newProgress > lastProgress && currentTask) {
          lastProgress = newProgress;
          chrome.runtime.sendMessage({
            action: 'taskProgress',
            taskId: currentTask.id,
            progress: Math.round(newProgress)
          });
        }
      }, 2000);
    });
  }

  /**
   * Extract results (URLs) from completed generation
   */
  function extractResults(elements) {
    const results = [];
    for (const el of elements) {
      if (el.tagName === 'VIDEO') {
        results.push({ type: 'video', url: el.src || el.querySelector('source')?.src });
      } else if (el.tagName === 'IMG') {
        results.push({ type: 'image', url: el.src });
      } else if (el.tagName === 'A' && el.href) {
        results.push({ type: 'download', url: el.href });
      }
    }
    return results;
  }

  /**
   * Auto download generated content
   */
  async function autoDownload(task) {
    const downloadBtns = findAllElements(SELECTORS.downloadButton);

    for (const btn of downloadBtns) {
      if (btn.tagName === 'A' && btn.href) {
        chrome.runtime.sendMessage({
          action: 'downloadFile',
          url: btn.href,
          filename: FlowUtils.generateFilename(
            task.type,
            task.prompt,
            0,
            task.type.includes('video') ? 'mp4' : 'png'
          ),
          task
        });
      } else {
        await FlowUtils.safeClick(btn);
        await FlowUtils.sleep(500);
      }
    }

    const videos = document.querySelectorAll('video[src]');
    for (let i = 0; i < videos.length; i++) {
      const src = videos[i].src;
      if (src && src.startsWith('blob:')) {
        chrome.runtime.sendMessage({
          action: 'downloadFile',
          url: src,
          filename: FlowUtils.generateFilename(task.type, task.prompt, i, 'mp4'),
          task
        });
      }
    }

    const images = document.querySelectorAll('img[src*="blob:"], img[src*="generated"]');
    for (let i = 0; i < images.length; i++) {
      const src = images[i].src;
      if (src) {
        chrome.runtime.sendMessage({
          action: 'downloadFile',
          url: src,
          filename: FlowUtils.generateFilename(task.type, task.prompt, i, 'png'),
          task
        });
      }
    }

    FlowLogger.download('Auto download initiated for generated content');
  }

  /**
   * Stop automation
   */
  function stopAutomation() {
    isAutomating = false;
    currentTask = null;
    if (observer) observer.disconnect();
    FlowLogger.automation('Automation stopped');
  }

  /**
   * Get automation status
   */
  function getStatus() {
    return {
      isAutomating,
      currentTask: currentTask?.id || null,
      observerActive: observer !== null
    };
  }

  /**
   * Destroy and cleanup
   */
  function destroy() {
    stopAutomation();
    observer = null;
  }

  return {
    init,
    executeTextToVideo,
    executeTextToImage,
    executeImageToVideo,
    executeImageToImage,
    executeComponentsToVideo,
    stopAutomation,
    getStatus,
    destroy,
    findElement,
    findCreateButton,
    SELECTORS
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = FlowAutomation;
}
