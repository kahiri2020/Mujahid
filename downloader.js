/**
 * FlowMaster AI - Download Manager
 * Handles file downloads, organization, and duplicate handling.
 */

const FlowDownloader = (() => {
  let settings = null;
  let downloadQueue = [];
  let isProcessing = false;

  /**
   * Initialize the downloader
   */
  async function init() {
    settings = await FlowStorage.getSettings();
    FlowLogger.info('Download manager initialized');
    return true;
  }

  /**
   * Download a file from URL
   */
  async function downloadFile(url, filename, task = null) {
    if (!url) {
      FlowLogger.warning('Download skipped: no URL provided');
      return null;
    }

    const downloadSettings = settings?.download || {};
    const baseFolder = downloadSettings.downloadFolder || 'FlowMaster';
    let subfolder = '';

    if (downloadSettings.folderOrganization && task) {
      const typeFolder = task.type.replace(/-/g, '_');
      const dateFolder = new Date().toISOString().split('T')[0];
      subfolder = `${typeFolder}/${dateFolder}`;
    }

    const fullPath = subfolder
      ? `${baseFolder}/${subfolder}/${filename}`
      : `${baseFolder}/${filename}`;

    const uniquePath = await getUniquePath(fullPath);

    try {
      const downloadId = await initiateDownload(url, uniquePath);

      const record = {
        downloadId,
        filename: uniquePath,
        url,
        type: task?.type || 'unknown',
        prompt: task?.prompt || '',
        size: null,
        status: 'downloading'
      };

      await FlowStorage.addDownload(record);
      await FlowStorage.updateStats({ totalDownloaded: 1 });
      FlowLogger.download(`Downloading: ${uniquePath}`);

      return downloadId;
    } catch (err) {
      FlowLogger.failure(`Download failed: ${err.message}`, { url, filename });
      return null;
    }
  }

  /**
   * Initiate a chrome.downloads.download
   */
  function initiateDownload(url, filename) {
    return new Promise((resolve, reject) => {
      if (typeof chrome !== 'undefined' && chrome.downloads) {
        chrome.downloads.download(
          {
            url,
            filename,
            saveAs: false,
            conflictAction: 'uniquify'
          },
          (downloadId) => {
            if (chrome.runtime.lastError) {
              reject(new Error(chrome.runtime.lastError.message));
            } else {
              resolve(downloadId);
            }
          }
        );
      } else {
        const a = document.createElement('a');
        a.href = url;
        a.download = filename.split('/').pop();
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        resolve(-1);
      }
    });
  }

  /**
   * Get unique filename path (avoid duplicates)
   */
  async function getUniquePath(filepath) {
    const downloads = await FlowStorage.getDownloads();
    const existingPaths = downloads.map(d => d.filename);

    if (!existingPaths.includes(filepath)) {
      return filepath;
    }

    const parts = filepath.split('.');
    const ext = parts.pop();
    const base = parts.join('.');
    let counter = 1;

    while (existingPaths.includes(`${base}_${counter}.${ext}`)) {
      counter++;
    }

    return `${base}_${counter}.${ext}`;
  }

  /**
   * Batch download multiple files
   */
  async function batchDownload(items) {
    const results = [];
    for (const item of items) {
      const result = await downloadFile(item.url, item.filename, item.task);
      results.push(result);
      await FlowUtils.sleep(500);
    }
    return results;
  }

  /**
   * Download from blob URL
   */
  async function downloadBlob(blobUrl, filename, task = null) {
    try {
      const response = await fetch(blobUrl);
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const result = await downloadFile(objectUrl, filename, task);
      URL.revokeObjectURL(objectUrl);
      return result;
    } catch (err) {
      FlowLogger.failure(`Blob download failed: ${err.message}`);
      return null;
    }
  }

  /**
   * Get download statistics
   */
  async function getStats() {
    const downloads = await FlowStorage.getDownloads();
    return {
      total: downloads.length,
      videos: downloads.filter(d => d.type?.includes('video')).length,
      images: downloads.filter(d => d.type?.includes('image')).length,
      recentDownloads: downloads.slice(0, 20)
    };
  }

  /**
   * Clear download history
   */
  async function clearHistory() {
    await FlowStorage.set(FlowStorage.KEYS.DOWNLOADS, []);
    FlowLogger.info('Download history cleared');
    return true;
  }

  /**
   * Refresh settings
   */
  async function refreshSettings() {
    settings = await FlowStorage.getSettings();
  }

  return {
    init,
    downloadFile,
    batchDownload,
    downloadBlob,
    getStats,
    clearHistory,
    refreshSettings
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = FlowDownloader;
}
