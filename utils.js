/**
 * FlowMaster AI - Utilities Module
 * Common helper functions used across the extension.
 */

const FlowUtils = (() => {
  /**
   * Wait for specified milliseconds
   */
  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Human-like delay with random variance
   */
  function humanDelay(baseMs = 1000, variance = 500) {
    const delay = baseMs + (Math.random() * variance * 2 - variance);
    return sleep(Math.max(200, delay));
  }

  /**
   * Wait for an element to appear in the DOM
   */
  function waitForElement(selector, timeout = 30000, parent = document) {
    return new Promise((resolve, reject) => {
      const existing = parent.querySelector(selector);
      if (existing) {
        resolve(existing);
        return;
      }

      const observer = new MutationObserver((mutations, obs) => {
        const el = parent.querySelector(selector);
        if (el) {
          obs.disconnect();
          resolve(el);
        }
      });

      observer.observe(parent, {
        childList: true,
        subtree: true
      });

      setTimeout(() => {
        observer.disconnect();
        reject(new Error(`Element "${selector}" not found within ${timeout}ms`));
      }, timeout);
    });
  }

  /**
   * Wait for element to disappear from DOM
   */
  function waitForElementRemoval(selector, timeout = 60000, parent = document) {
    return new Promise((resolve, reject) => {
      const existing = parent.querySelector(selector);
      if (!existing) {
        resolve(true);
        return;
      }

      const observer = new MutationObserver(() => {
        const el = parent.querySelector(selector);
        if (!el) {
          observer.disconnect();
          resolve(true);
        }
      });

      observer.observe(parent, {
        childList: true,
        subtree: true
      });

      setTimeout(() => {
        observer.disconnect();
        reject(new Error(`Element "${selector}" did not disappear within ${timeout}ms`));
      }, timeout);
    });
  }

  /**
   * Safely click an element with human-like behavior
   */
  async function safeClick(element, options = {}) {
    if (!element) throw new Error('Cannot click null element');
    if (element.disabled) throw new Error('Element is disabled');

    element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    await sleep(200);

    if (options.humanLike) {
      await humanDelay(300, 150);
    }

    element.focus();
    element.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    await sleep(50);
    element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    await sleep(50);
    element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    element.click();
    element.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));

    return true;
  }

  /**
   * Safely type text into an input/textarea with human-like behavior
   */
  async function safeType(element, text, options = {}) {
    if (!element) throw new Error('Cannot type into null element');

    element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    element.focus();
    await sleep(100);

    element.value = '';
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));

    if (options.humanLike) {
      for (const char of text) {
        element.value += char;
        element.dispatchEvent(new Event('input', { bubbles: true }));
        element.dispatchEvent(new KeyboardEvent('keydown', { key: char, bubbles: true }));
        element.dispatchEvent(new KeyboardEvent('keypress', { key: char, bubbles: true }));
        element.dispatchEvent(new KeyboardEvent('keyup', { key: char, bubbles: true }));
        await sleep(30 + Math.random() * 70);
      }
    } else {
      element.value = text;
      element.dispatchEvent(new Event('input', { bubbles: true }));
    }

    element.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  /**
   * Set text for contenteditable elements (like Google Flow text areas)
   */
  async function setContentEditable(element, text, options = {}) {
    if (!element) throw new Error('Cannot type into null element');

    element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    element.focus();
    await sleep(100);

    element.textContent = '';
    element.dispatchEvent(new Event('input', { bubbles: true }));

    if (options.humanLike) {
      for (const char of text) {
        element.textContent += char;
        element.dispatchEvent(new Event('input', { bubbles: true }));
        await sleep(20 + Math.random() * 50);
      }
    } else {
      element.textContent = text;
      element.dispatchEvent(new Event('input', { bubbles: true }));
    }

    element.dispatchEvent(new Event('change', { bubbles: true }));
    element.dispatchEvent(new Event('blur', { bubbles: true }));
    return true;
  }

  /**
   * Find element by text content
   */
  function findElementByText(text, tag = '*', parent = document) {
    const elements = parent.querySelectorAll(tag);
    for (const el of elements) {
      if (el.textContent.trim().toLowerCase().includes(text.toLowerCase())) {
        return el;
      }
    }
    return null;
  }

  /**
   * Find button by text content
   */
  function findButton(text, parent = document) {
    const selectors = ['button', '[role="button"]', 'a', 'div[tabindex]'];
    for (const selector of selectors) {
      const elements = parent.querySelectorAll(selector);
      for (const el of elements) {
        const elText = el.textContent.trim().toLowerCase();
        if (elText === text.toLowerCase() || elText.includes(text.toLowerCase())) {
          return el;
        }
      }
    }
    return null;
  }

  /**
   * Parse prompts from text (separated by blank lines)
   */
  function parsePrompts(text) {
    if (!text || !text.trim()) return [];
    return text
      .split(/\n\s*\n/)
      .map(p => p.trim())
      .filter(p => p.length > 0);
  }

  /**
   * Parse prompts from a .txt file
   */
  function parsePromptsFromFile(fileContent) {
    return parsePrompts(fileContent);
  }

  /**
   * Format timestamp to human readable
   */
  function formatTime(timestamp) {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  }

  /**
   * Format date to human readable
   */
  function formatDate(timestamp) {
    const date = new Date(timestamp);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  }

  /**
   * Format duration in ms to readable string
   */
  function formatDuration(ms) {
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${Math.round(ms / 1000)}s`;
    const minutes = Math.floor(ms / 60000);
    const seconds = Math.round((ms % 60000) / 1000);
    return `${minutes}m ${seconds}s`;
  }

  /**
   * Estimate completion time
   */
  function estimateCompletion(completed, total, avgTimePerItem) {
    const remaining = total - completed;
    const estimatedMs = remaining * avgTimePerItem;
    return {
      remaining,
      estimatedMs,
      estimatedText: formatDuration(estimatedMs)
    };
  }

  /**
   * Truncate string
   */
  function truncate(str, maxLength = 50) {
    if (str.length <= maxLength) return str;
    return str.substring(0, maxLength - 3) + '...';
  }

  /**
   * Sanitize filename
   */
  function sanitizeFilename(name) {
    return name
      .replace(/[<>:"/\\|?*]/g, '_')
      .replace(/\s+/g, '_')
      .replace(/_+/g, '_')
      .substring(0, 100);
  }

  /**
   * Generate download filename
   */
  function generateFilename(type, prompt, index, extension) {
    const sanitized = sanitizeFilename(prompt).substring(0, 40);
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').substring(0, 19);
    return `${type}_${sanitized}_${index}_${timestamp}.${extension}`;
  }

  /**
   * Debounce function
   */
  function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
      const later = () => {
        clearTimeout(timeout);
        func(...args);
      };
      clearTimeout(timeout);
      timeout = setTimeout(later, wait);
    };
  }

  /**
   * Throttle function
   */
  function throttle(func, limit) {
    let inThrottle;
    return function (...args) {
      if (!inThrottle) {
        func.apply(this, args);
        inThrottle = true;
        setTimeout(() => (inThrottle = false), limit);
      }
    };
  }

  /**
   * Check if current page is Google Flow
   */
  function isGoogleFlowPage() {
    return window.location.href.includes('labs.google') &&
           window.location.href.includes('flow');
  }

  /**
   * Detect error messages on page
   */
  function detectErrors() {
    const errorPatterns = [
      'cannot create',
      'try again later',
      'server overloaded',
      'network failure',
      'something went wrong',
      'error occurred',
      'failed to generate',
      'rate limit',
      'too many requests',
      'unavailable'
    ];

    const bodyText = document.body.innerText.toLowerCase();
    for (const pattern of errorPatterns) {
      if (bodyText.includes(pattern)) {
        return { found: true, message: pattern };
      }
    }
    return { found: false, message: null };
  }

  /**
   * Convert image file to data URL
   */
  function fileToDataURL(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target.result);
      reader.onerror = (e) => reject(e);
      reader.readAsDataURL(file);
    });
  }

  /**
   * Read text file content
   */
  function readTextFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target.result);
      reader.onerror = (e) => reject(e);
      reader.readAsText(file);
    });
  }

  /**
   * Get status badge HTML
   */
  function getStatusBadge(status) {
    const colors = {
      pending: 'bg-yellow-500/20 text-yellow-400',
      running: 'bg-blue-500/20 text-blue-400',
      completed: 'bg-green-500/20 text-green-400',
      failed: 'bg-red-500/20 text-red-400',
      paused: 'bg-gray-500/20 text-gray-400',
      retrying: 'bg-orange-500/20 text-orange-400'
    };
    const colorClass = colors[status] || colors.pending;
    return `<span class="px-2 py-0.5 rounded-full text-xs font-medium ${colorClass}">${status.toUpperCase()}</span>`;
  }

  return {
    sleep,
    humanDelay,
    waitForElement,
    waitForElementRemoval,
    safeClick,
    safeType,
    setContentEditable,
    findElementByText,
    findButton,
    parsePrompts,
    parsePromptsFromFile,
    formatTime,
    formatDate,
    formatDuration,
    estimateCompletion,
    truncate,
    sanitizeFilename,
    generateFilename,
    debounce,
    throttle,
    isGoogleFlowPage,
    detectErrors,
    fileToDataURL,
    readTextFile,
    getStatusBadge
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = FlowUtils;
}
