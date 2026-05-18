/**
 * FlowMaster AI - Settings Module
 * Manages extension settings UI binding, validation, and persistence.
 */

const FlowSettings = (() => {
  let currentSettings = null;

  /**
   * Load settings from storage
   */
  async function load() {
    currentSettings = await FlowStorage.getSettings();
    return currentSettings;
  }

  /**
   * Save settings to storage
   */
  async function save(settings) {
    const validated = validate(settings);
    await FlowStorage.saveSettings(validated);
    currentSettings = validated;
    FlowLogger.info('Settings saved');
    return validated;
  }

  /**
   * Get current settings (cached)
   */
  function get() {
    return currentSettings;
  }

  /**
   * Validate settings values
   */
  function validate(settings) {
    const defaults = FlowStorage.DEFAULT_SETTINGS;
    const validated = {
      general: { ...defaults.general },
      download: { ...defaults.download },
      advanced: { ...defaults.advanced }
    };

    if (settings.general) {
      const g = settings.general;
      validated.general.defaultMode = g.defaultMode || defaults.general.defaultMode;
      validated.general.aspectRatio = g.aspectRatio || defaults.general.aspectRatio;
      validated.general.promptDelay = clamp(parseInt(g.promptDelay) || defaults.general.promptDelay, 500, 30000);
      validated.general.concurrentPrompts = clamp(parseInt(g.concurrentPrompts) || 1, 1, 5);
      validated.general.outputsPerPrompt = clamp(parseInt(g.outputsPerPrompt) || 1, 1, 4);
      validated.general.retryCount = clamp(parseInt(g.retryCount) || 3, 0, 10);
      validated.general.videoDuration = g.videoDuration || defaults.general.videoDuration;
      validated.general.videoModel = g.videoModel || defaults.general.videoModel;
    }

    if (settings.download) {
      const d = settings.download;
      validated.download.autoDownload = typeof d.autoDownload === 'boolean' ? d.autoDownload : defaults.download.autoDownload;
      validated.download.videoQuality = d.videoQuality || defaults.download.videoQuality;
      validated.download.imageQuality = d.imageQuality || defaults.download.imageQuality;
      validated.download.folderOrganization = typeof d.folderOrganization === 'boolean' ? d.folderOrganization : defaults.download.folderOrganization;
      validated.download.downloadFolder = sanitizeFolderName(d.downloadFolder) || defaults.download.downloadFolder;
    }

    if (settings.advanced) {
      const a = settings.advanced;
      validated.advanced.humanLikeDelays = typeof a.humanLikeDelays === 'boolean' ? a.humanLikeDelays : defaults.advanced.humanLikeDelays;
      validated.advanced.autoRetry = typeof a.autoRetry === 'boolean' ? a.autoRetry : defaults.advanced.autoRetry;
      validated.advanced.mutationSensitivity = ['low', 'medium', 'high'].includes(a.mutationSensitivity) ? a.mutationSensitivity : defaults.advanced.mutationSensitivity;
      validated.advanced.zoomAdjustment = clamp(parseInt(a.zoomAdjustment) || 100, 50, 200);
      validated.advanced.autoScrolling = typeof a.autoScrolling === 'boolean' ? a.autoScrolling : defaults.advanced.autoScrolling;
      validated.advanced.retryInterval = clamp(parseInt(a.retryInterval) || 30000, 5000, 120000);
    }

    return validated;
  }

  /**
   * Clamp number between min and max
   */
  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  /**
   * Sanitize folder name
   */
  function sanitizeFolderName(name) {
    if (!name) return '';
    return name.replace(/[<>:"|?*]/g, '_').replace(/\/{2,}/g, '/');
  }

  /**
   * Reset settings to defaults
   */
  async function reset() {
    const defaults = { ...FlowStorage.DEFAULT_SETTINGS };
    await FlowStorage.saveSettings(defaults);
    currentSettings = defaults;
    FlowLogger.info('Settings reset to defaults');
    return defaults;
  }

  /**
   * Export settings as JSON string
   */
  function exportJSON() {
    return JSON.stringify(currentSettings, null, 2);
  }

  /**
   * Import settings from JSON string
   */
  async function importJSON(jsonString) {
    try {
      const parsed = JSON.parse(jsonString);
      return await save(parsed);
    } catch (err) {
      FlowLogger.error('Failed to import settings: invalid JSON');
      throw new Error('Invalid settings JSON');
    }
  }

  /**
   * Populate settings form in popup
   */
  function populateForm(formElement) {
    if (!currentSettings || !formElement) return;

    const inputs = formElement.querySelectorAll('[data-setting]');
    inputs.forEach(input => {
      const path = input.dataset.setting.split('.');
      let value = currentSettings;
      for (const key of path) {
        value = value?.[key];
      }

      if (value === undefined) return;

      if (input.type === 'checkbox') {
        input.checked = value;
      } else if (input.type === 'range') {
        input.value = value;
        const display = input.parentElement?.querySelector('.range-value');
        if (display) display.textContent = value;
      } else if (input.tagName === 'SELECT') {
        input.value = value;
      } else {
        input.value = value;
      }
    });
  }

  /**
   * Collect settings from form
   */
  function collectFromForm(formElement) {
    if (!formElement) return null;

    const settings = {
      general: {},
      download: {},
      advanced: {}
    };

    const inputs = formElement.querySelectorAll('[data-setting]');
    inputs.forEach(input => {
      const path = input.dataset.setting.split('.');
      if (path.length !== 2) return;

      const [section, key] = path;
      let value;

      if (input.type === 'checkbox') {
        value = input.checked;
      } else if (input.type === 'number' || input.type === 'range') {
        value = parseInt(input.value);
      } else {
        value = input.value;
      }

      if (settings[section]) {
        settings[section][key] = value;
      }
    });

    return settings;
  }

  return {
    load,
    save,
    get,
    validate,
    reset,
    exportJSON,
    importJSON,
    populateForm,
    collectFromForm
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = FlowSettings;
}
