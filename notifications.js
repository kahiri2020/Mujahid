/**
 * FlowMaster AI - Notifications Module
 * Toast notifications and Chrome notification handling.
 */

const FlowNotifications = (() => {
  let toastContainer = null;

  /**
   * Initialize toast container in the DOM
   */
  function initToastContainer() {
    if (toastContainer) return;
    toastContainer = document.createElement('div');
    toastContainer.id = 'fm-toast-container';
    toastContainer.className = 'fixed top-4 right-4 z-[9999] flex flex-col gap-2 max-w-sm';
    document.body.appendChild(toastContainer);
  }

  /**
   * Show a toast notification in the UI
   */
  function showToast(message, type = 'info', duration = 4000) {
    initToastContainer();

    const colors = {
      success: 'from-green-600/90 to-green-800/90 border-green-500/50',
      error: 'from-red-600/90 to-red-800/90 border-red-500/50',
      warning: 'from-yellow-600/90 to-yellow-800/90 border-yellow-500/50',
      info: 'from-blue-600/90 to-blue-800/90 border-blue-500/50'
    };

    const icons = {
      success: '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>',
      error: '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>',
      warning: '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z"/></svg>',
      info: '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>'
    };

    const colorClass = colors[type] || colors.info;
    const iconHtml = icons[type] || icons.info;

    const toast = document.createElement('div');
    toast.className = `toast-item bg-gradient-to-r ${colorClass} border backdrop-blur-xl rounded-xl px-4 py-3 shadow-2xl flex items-center gap-3 text-white transform translate-x-full transition-transform duration-300`;
    toast.innerHTML = `
      <span class="shrink-0">${iconHtml}</span>
      <p class="text-sm font-medium flex-1">${message}</p>
      <button class="toast-close shrink-0 opacity-60 hover:opacity-100 transition-opacity" aria-label="Close">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
      </button>
    `;

    toast.querySelector('.toast-close').addEventListener('click', () => removeToast(toast));

    toastContainer.appendChild(toast);

    requestAnimationFrame(() => {
      toast.classList.remove('translate-x-full');
      toast.classList.add('translate-x-0');
    });

    if (duration > 0) {
      setTimeout(() => removeToast(toast), duration);
    }

    return toast;
  }

  /**
   * Remove a toast element with animation
   */
  function removeToast(toast) {
    if (!toast || !toast.parentNode) return;
    toast.classList.remove('translate-x-0');
    toast.classList.add('translate-x-full');
    setTimeout(() => {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 300);
  }

  /**
   * Send a Chrome browser notification
   */
  function sendChromeNotification(title, message, type = 'basic') {
    if (typeof chrome !== 'undefined' && chrome.notifications) {
      chrome.notifications.create({
        type,
        iconUrl: 'assets/icons/icon128.png',
        title: `FlowMaster: ${title}`,
        message,
        priority: 1
      });
    }
  }

  /**
   * Convenience methods
   */
  function success(message) { return showToast(message, 'success'); }
  function error(message) { return showToast(message, 'error', 6000); }
  function warning(message) { return showToast(message, 'warning', 5000); }
  function info(message) { return showToast(message, 'info'); }

  return {
    showToast,
    removeToast,
    sendChromeNotification,
    success,
    error,
    warning,
    info
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = FlowNotifications;
}
