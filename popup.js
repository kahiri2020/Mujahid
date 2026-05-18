/**
 * FlowMaster AI - Popup UI Controller
 * Handles all popup interactions, page navigation, form submissions,
 * queue display, logs, downloads, and settings management.
 */

(function () {
  'use strict';

  /* ====== STATE ====== */
  let currentPage = 'dashboard';
  let refreshInterval = null;
  let imageStores = {
    'i2v': [],
    'c2v': [],
    'i2i': []
  };
  let currentLogFilter = 'all';

  /* ====== INIT ====== */
  document.addEventListener('DOMContentLoaded', async () => {
    initSidebar();
    initDashboard();
    initTextToVideo();
    initImageToVideo();
    initComponentsToVideo();
    initTextToImage();
    initImageToImage();
    initQueue();
    initDownloads();
    initLogs();
    initSettings();
    checkFlowTab();
    startAutoRefresh();
    refreshCurrentPage();
  });

  /* ====== SIDEBAR NAVIGATION ====== */
  function initSidebar() {
    const items = document.querySelectorAll('.sidebar-item');
    items.forEach(item => {
      item.addEventListener('click', () => {
        const page = item.dataset.page;
        if (!page) return;
        navigateTo(page);
      });
    });
  }

  function navigateTo(page) {
    document.querySelectorAll('.sidebar-item').forEach(i => i.classList.remove('active'));
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));

    const sidebarItem = document.querySelector(`.sidebar-item[data-page="${page}"]`);
    const pageEl = document.getElementById(`page-${page}`);

    if (sidebarItem) sidebarItem.classList.add('active');
    if (pageEl) pageEl.classList.add('active');

    const titles = {
      'dashboard': 'Dashboard',
      'queue': 'Queue Manager',
      'text-to-video': 'Text to Video',
      'image-to-video': 'Image to Video',
      'components-to-video': 'Components to Video',
      'text-to-image': 'Text to Image',
      'image-to-image': 'Image to Image',
      'downloads': 'Downloads',
      'logs': 'Activity Logs',
      'settings': 'Settings'
    };
    document.getElementById('page-title').textContent = titles[page] || page;
    currentPage = page;
    refreshCurrentPage();
  }

  /* ====== AUTO REFRESH ====== */
  function startAutoRefresh() {
    refreshInterval = setInterval(() => {
      refreshCurrentPage();
    }, 3000);
  }

  function refreshCurrentPage() {
    switch (currentPage) {
      case 'dashboard': refreshDashboard(); break;
      case 'queue': refreshQueue(); break;
      case 'downloads': refreshDownloads(); break;
      case 'logs': refreshLogs(); break;
    }
  }

  /* ====== CHECK FLOW TAB ====== */
  async function checkFlowTab() {
    try {
      const response = await sendMessage({ action: 'checkFlowTab' });
      const badge = document.getElementById('connection-badge');
      const text = document.getElementById('connection-text');

      if (response && response.found) {
        badge.style.borderColor = 'rgba(74, 222, 128, 0.2)';
        badge.style.background = 'rgba(74, 222, 128, 0.1)';
        badge.querySelector('.dot').style.background = '#4ade80';
        text.textContent = 'Connected';
        text.style.color = '#4ade80';
      } else {
        badge.style.borderColor = 'rgba(251, 146, 60, 0.2)';
        badge.style.background = 'rgba(251, 146, 60, 0.1)';
        badge.querySelector('.dot').style.background = '#fb923c';
        text.textContent = 'No Flow Tab';
        text.style.color = '#fb923c';
      }
    } catch (e) {
      const text = document.getElementById('connection-text');
      text.textContent = 'Disconnected';
      text.style.color = '#f87171';
    }
  }

  /* ====== DASHBOARD ====== */
  function initDashboard() {
    document.getElementById('dash-start-btn').addEventListener('click', async () => {
      await sendMessage({ action: 'startQueue' });
      showToast('Queue started', 'success');
      refreshDashboard();
    });
    document.getElementById('dash-pause-btn').addEventListener('click', async () => {
      await sendMessage({ action: 'pauseQueue' });
      showToast('Queue paused', 'warning');
      refreshDashboard();
    });
    document.getElementById('dash-stop-btn').addEventListener('click', async () => {
      await sendMessage({ action: 'stopQueue' });
      showToast('Queue stopped', 'info');
      refreshDashboard();
    });
    document.getElementById('dash-open-flow').addEventListener('click', () => {
      chrome.tabs.create({ url: 'https://labs.google/fx/tools/flow/' });
    });
  }

  async function refreshDashboard() {
    try {
      const [statsRes, queueRes, logsRes] = await Promise.all([
        sendMessage({ action: 'getStats' }),
        sendMessage({ action: 'getQueueStatus' }),
        sendMessage({ action: 'getLogs' })
      ]);

      const stats = statsRes?.stats || {};
      document.getElementById('stat-generated').textContent = stats.totalGenerated || 0;
      document.getElementById('stat-downloaded').textContent = stats.totalDownloaded || 0;
      document.getElementById('stat-failed').textContent = stats.totalFailed || 0;

      if (queueRes) {
        document.getElementById('stat-queued').textContent = queueRes.pending || 0;
        document.getElementById('dash-queue-percent').textContent = `${queueRes.progress || 0}%`;
        document.getElementById('dash-progress-fill').style.width = `${queueRes.progress || 0}%`;

        const isRunning = queueRes.isRunning;
        const isPaused = queueRes.isPaused;
        document.getElementById('dash-start-btn').disabled = isRunning && !isPaused;
        document.getElementById('dash-pause-btn').disabled = !isRunning || isPaused;
        document.getElementById('dash-stop-btn').disabled = !isRunning;

        if (isRunning && isPaused) {
          document.getElementById('dash-queue-status').textContent = 'Paused';
        } else if (isRunning) {
          document.getElementById('dash-queue-status').textContent = 'Running';
        } else {
          document.getElementById('dash-queue-status').textContent = 'Idle';
        }
      }

      const logs = logsRes?.logs || [];
      const container = document.getElementById('dash-recent-logs');
      if (logs.length > 0) {
        container.innerHTML = logs.slice(0, 8).map(log => formatLogEntry(log)).join('');
      }
    } catch (e) {
      console.error('Dashboard refresh error:', e);
    }
  }

  /* ====== TEXT TO VIDEO ====== */
  function initTextToVideo() {
    const textarea = document.getElementById('t2v-prompts');
    const fileZone = document.getElementById('t2v-file-zone');
    const fileInput = document.getElementById('t2v-file-input');
    const countEl = document.getElementById('t2v-prompt-count');

    textarea.addEventListener('input', () => {
      const prompts = parsePrompts(textarea.value);
      countEl.textContent = `${prompts.length} prompt(s) detected`;
    });

    fileZone.addEventListener('click', () => fileInput.click());
    fileZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      fileZone.classList.add('dragover');
    });
    fileZone.addEventListener('dragleave', () => fileZone.classList.remove('dragover'));
    fileZone.addEventListener('drop', (e) => {
      e.preventDefault();
      fileZone.classList.remove('dragover');
      const file = e.dataTransfer.files[0];
      if (file && file.name.endsWith('.txt')) {
        loadTextFile(file, textarea, countEl);
      }
    });
    fileInput.addEventListener('change', () => {
      const file = fileInput.files[0];
      if (file) loadTextFile(file, textarea, countEl);
    });

    document.getElementById('t2v-add-queue').addEventListener('click', () => {
      addPromptsToQueue('text-to-video', textarea.value, {
        duration: document.getElementById('t2v-duration').value,
        model: document.getElementById('t2v-model').value
      });
    });

    document.getElementById('t2v-start-now').addEventListener('click', () => {
      addPromptsToQueue('text-to-video', textarea.value, {
        duration: document.getElementById('t2v-duration').value,
        model: document.getElementById('t2v-model').value
      }, true);
    });
  }

  /* ====== IMAGE TO VIDEO ====== */
  function initImageToVideo() {
    const uploadZone = document.getElementById('i2v-upload-zone');
    const fileInput = document.getElementById('i2v-file-input');
    const previewGrid = document.getElementById('i2v-preview-grid');

    setupImageUpload(uploadZone, fileInput, previewGrid, 'i2v');

    document.getElementById('i2v-add-queue').addEventListener('click', () => {
      addImageTasksToQueue('image-to-video', 'i2v');
    });

    document.getElementById('i2v-start-now').addEventListener('click', () => {
      addImageTasksToQueue('image-to-video', 'i2v', true);
    });
  }

  /* ====== COMPONENTS TO VIDEO ====== */
  function initComponentsToVideo() {
    const uploadZone = document.getElementById('c2v-upload-zone');
    const fileInput = document.getElementById('c2v-file-input');
    const previewGrid = document.getElementById('c2v-preview-grid');

    setupImageUpload(uploadZone, fileInput, previewGrid, 'c2v');

    document.getElementById('c2v-add-queue').addEventListener('click', () => {
      addComponentTasksToQueue();
    });

    document.getElementById('c2v-start-now').addEventListener('click', () => {
      addComponentTasksToQueue(true);
    });
  }

  /* ====== TEXT TO IMAGE ====== */
  function initTextToImage() {
    const textarea = document.getElementById('t2i-prompts');
    const fileZone = document.getElementById('t2i-file-zone');
    const fileInput = document.getElementById('t2i-file-input');
    const countEl = document.getElementById('t2i-prompt-count');

    textarea.addEventListener('input', () => {
      const prompts = parsePrompts(textarea.value);
      countEl.textContent = `${prompts.length} prompt(s) detected`;
    });

    fileZone.addEventListener('click', () => fileInput.click());
    fileZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      fileZone.classList.add('dragover');
    });
    fileZone.addEventListener('dragleave', () => fileZone.classList.remove('dragover'));
    fileZone.addEventListener('drop', (e) => {
      e.preventDefault();
      fileZone.classList.remove('dragover');
      const file = e.dataTransfer.files[0];
      if (file && file.name.endsWith('.txt')) loadTextFile(file, textarea, countEl);
    });
    fileInput.addEventListener('change', () => {
      const file = fileInput.files[0];
      if (file) loadTextFile(file, textarea, countEl);
    });

    document.getElementById('t2i-add-queue').addEventListener('click', () => {
      addPromptsToQueue('text-to-image', textarea.value, {
        aspectRatio: document.getElementById('t2i-aspect').value,
        quality: document.getElementById('t2i-quality').value
      });
    });

    document.getElementById('t2i-start-now').addEventListener('click', () => {
      addPromptsToQueue('text-to-image', textarea.value, {
        aspectRatio: document.getElementById('t2i-aspect').value,
        quality: document.getElementById('t2i-quality').value
      }, true);
    });
  }

  /* ====== IMAGE TO IMAGE ====== */
  function initImageToImage() {
    const uploadZone = document.getElementById('i2i-upload-zone');
    const fileInput = document.getElementById('i2i-file-input');
    const previewGrid = document.getElementById('i2i-preview-grid');

    setupImageUpload(uploadZone, fileInput, previewGrid, 'i2i');

    document.getElementById('i2i-add-queue').addEventListener('click', () => {
      addImageTasksToQueue('image-to-image', 'i2i');
    });

    document.getElementById('i2i-start-now').addEventListener('click', () => {
      addImageTasksToQueue('image-to-image', 'i2i', true);
    });
  }

  /* ====== QUEUE PAGE ====== */
  function initQueue() {
    document.getElementById('q-start-btn').addEventListener('click', async () => {
      await sendMessage({ action: 'startQueue' });
      showToast('Queue started', 'success');
      refreshQueue();
    });
    document.getElementById('q-pause-btn').addEventListener('click', async () => {
      await sendMessage({ action: 'pauseQueue' });
      showToast('Queue paused', 'warning');
      refreshQueue();
    });
    document.getElementById('q-resume-btn').addEventListener('click', async () => {
      await sendMessage({ action: 'resumeQueue' });
      showToast('Queue resumed', 'success');
      refreshQueue();
    });
    document.getElementById('q-stop-btn').addEventListener('click', async () => {
      await sendMessage({ action: 'stopQueue' });
      showToast('Queue stopped', 'info');
      refreshQueue();
    });
    document.getElementById('q-clear-btn').addEventListener('click', async () => {
      await sendMessage({ action: 'clearCompleted' });
      showToast('Completed tasks cleared', 'info');
      refreshQueue();
    });
  }

  async function refreshQueue() {
    try {
      const response = await sendMessage({ action: 'getQueueStatus' });
      if (!response) return;

      document.getElementById('q-pending-count').textContent = `${response.pending || 0} Pending`;
      document.getElementById('q-running-count').textContent = `${response.running || 0} Running`;
      document.getElementById('q-completed-count').textContent = `${response.completed || 0} Done`;
      document.getElementById('q-failed-count').textContent = `${response.failed || 0} Failed`;
      document.getElementById('queue-progress-fill').style.width = `${response.progress || 0}%`;

      const isRunning = response.isRunning;
      const isPaused = response.isPaused;
      document.getElementById('q-start-btn').disabled = isRunning && !isPaused;
      document.getElementById('q-pause-btn').disabled = !isRunning || isPaused;
      document.getElementById('q-resume-btn').disabled = !isPaused;
      document.getElementById('q-stop-btn').disabled = !isRunning;

      if (response.total > 0 && response.completed < response.total) {
        const remaining = response.total - response.completed;
        const estMinutes = Math.ceil(remaining * 1.5);
        document.getElementById('q-est-time').textContent = `ETA: ~${estMinutes}m`;
      } else {
        document.getElementById('q-est-time').textContent = 'ETA: --';
      }

      renderQueueList(response.queue || []);
    } catch (e) {
      console.error('Queue refresh error:', e);
    }
  }

  function renderQueueList(queue) {
    const container = document.getElementById('queue-list');

    if (queue.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">📋</div>
          <div class="empty-state-text">Queue is empty</div>
          <div class="empty-state-hint">Add tasks from the generation pages</div>
        </div>`;
      return;
    }

    container.innerHTML = queue.map(task => {
      const typeIcons = {
        'text-to-video': '🎬',
        'image-to-video': '🖼️',
        'components-to-video': '🧩',
        'text-to-image': '🎨',
        'image-to-image': '✏️'
      };
      const icon = typeIcons[task.type] || '📄';
      const statusBadge = getStatusBadgeHTML(task.status);
      const prompt = truncate(task.prompt || 'No prompt', 35);
      const time = formatTime(task.createdAt);
      const progress = task.status === 'running' ? `
        <div class="progress-bar" style="margin:4px 0 0 0;height:4px;">
          <div class="progress-fill" style="width:${task.progress || 0}%"></div>
        </div>` : '';
      const errorMsg = task.error ? `<div style="font-size:10px;color:#f87171;margin-top:2px;">${truncate(task.error, 40)}</div>` : '';

      const retryBtn = task.status === 'failed' ? `<button class="btn-icon" title="Retry" data-action="retry" data-id="${task.id}">↻</button>` : '';
      const deleteBtn = `<button class="btn-icon" title="Delete" data-action="delete" data-id="${task.id}">✕</button>`;

      return `
        <div class="queue-item">
          <div class="queue-item-icon" style="background:rgba(99,102,241,0.15);color:#a5b4fc;">${icon}</div>
          <div class="queue-item-info">
            <div class="queue-item-title">${prompt}</div>
            <div class="queue-item-meta">${task.type} · ${time} ${statusBadge}</div>
            ${progress}
            ${errorMsg}
          </div>
          <div class="queue-item-actions">
            ${retryBtn}
            ${deleteBtn}
          </div>
        </div>`;
    }).join('');

    container.querySelectorAll('[data-action="retry"]').forEach(btn => {
      btn.addEventListener('click', async () => {
        await sendMessage({ action: 'retryTask', taskId: btn.dataset.id });
        showToast('Task queued for retry', 'info');
        refreshQueue();
      });
    });

    container.querySelectorAll('[data-action="delete"]').forEach(btn => {
      btn.addEventListener('click', async () => {
        await sendMessage({ action: 'deleteTask', taskId: btn.dataset.id });
        showToast('Task deleted', 'info');
        refreshQueue();
      });
    });
  }

  /* ====== DOWNLOADS PAGE ====== */
  function initDownloads() {
    document.getElementById('dl-clear-btn').addEventListener('click', async () => {
      await sendMessage({ action: 'clearDownloads' });
      showToast('Download history cleared', 'info');
      refreshDownloads();
    });
  }

  async function refreshDownloads() {
    try {
      const response = await sendMessage({ action: 'getDownloads' });
      const downloads = response?.downloads || [];

      const videos = downloads.filter(d => d.type?.includes('video')).length;
      const images = downloads.filter(d => d.type?.includes('image')).length;

      document.getElementById('dl-total-count').textContent = `${downloads.length} Total`;
      document.getElementById('dl-video-count').textContent = `${videos} Videos`;
      document.getElementById('dl-image-count').textContent = `${images} Images`;

      const container = document.getElementById('downloads-list');
      if (downloads.length === 0) {
        container.innerHTML = `
          <div class="empty-state">
            <div class="empty-state-icon">📥</div>
            <div class="empty-state-text">No downloads yet</div>
            <div class="empty-state-hint">Generated files will appear here</div>
          </div>`;
        return;
      }

      container.innerHTML = downloads.slice(0, 50).map(dl => {
        const isVideo = dl.type?.includes('video');
        const icon = isVideo ? '🎬' : '🖼️';
        const name = dl.filename?.split('/').pop() || 'Unknown';
        const time = formatTime(dl.downloadedAt);
        const prompt = truncate(dl.prompt || '', 30);

        return `
          <div class="download-item">
            <div class="download-item-icon">${icon}</div>
            <div class="download-item-info">
              <div class="download-item-name">${name}</div>
              <div class="download-item-meta">${dl.type} · ${time}${prompt ? ' · ' + prompt : ''}</div>
            </div>
          </div>`;
      }).join('');
    } catch (e) {
      console.error('Downloads refresh error:', e);
    }
  }

  /* ====== LOGS PAGE ====== */
  function initLogs() {
    document.getElementById('logs-clear-btn').addEventListener('click', async () => {
      await sendMessage({ action: 'clearLogs' });
      showToast('Logs cleared', 'info');
      refreshLogs();
    });

    document.getElementById('logs-filter-all').addEventListener('click', () => { currentLogFilter = 'all'; refreshLogs(); });
    document.getElementById('logs-filter-success').addEventListener('click', () => { currentLogFilter = 'success'; refreshLogs(); });
    document.getElementById('logs-filter-error').addEventListener('click', () => { currentLogFilter = 'error'; refreshLogs(); });
    document.getElementById('logs-filter-automation').addEventListener('click', () => { currentLogFilter = 'automation'; refreshLogs(); });
  }

  async function refreshLogs() {
    try {
      const response = await sendMessage({ action: 'getLogs' });
      let logs = response?.logs || [];

      if (currentLogFilter !== 'all') {
        if (currentLogFilter === 'error') {
          logs = logs.filter(l => l.type === 'failure' || l.type === 'error');
        } else {
          logs = logs.filter(l => l.type === currentLogFilter);
        }
      }

      const container = document.getElementById('logs-list');
      if (logs.length === 0) {
        container.innerHTML = `
          <div class="empty-state">
            <div class="empty-state-icon">📋</div>
            <div class="empty-state-text">No logs yet</div>
            <div class="empty-state-hint">Activity logs will appear here</div>
          </div>`;
        return;
      }

      container.innerHTML = logs.slice(0, 100).map(log => formatLogEntry(log)).join('');
    } catch (e) {
      console.error('Logs refresh error:', e);
    }
  }

  /* ====== SETTINGS PAGE ====== */
  function initSettings() {
    loadSettings();

    document.getElementById('settings-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const settings = collectSettings();
      await sendMessage({ action: 'saveSettings', settings });
      showToast('Settings saved successfully', 'success');
    });

    document.getElementById('settings-reset-btn').addEventListener('click', async () => {
      const response = await sendMessage({ action: 'resetSettings' });
      if (response?.settings) {
        populateSettings(response.settings);
        showToast('Settings reset to defaults', 'info');
      }
    });

    document.getElementById('settings-export-btn').addEventListener('click', async () => {
      const response = await sendMessage({ action: 'exportData' });
      if (response?.data) {
        const blob = new Blob([JSON.stringify(response.data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `flowmaster_backup_${new Date().toISOString().split('T')[0]}.json`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('Data exported', 'success');
      }
    });

    document.getElementById('settings-import-btn').addEventListener('click', () => {
      document.getElementById('settings-import-input').click();
    });

    document.getElementById('settings-import-input').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const text = await readFile(file);
        const data = JSON.parse(text);
        await sendMessage({ action: 'importData', data });
        showToast('Data imported successfully', 'success');
        loadSettings();
      } catch (err) {
        showToast('Failed to import: invalid JSON', 'error');
      }
    });
  }

  async function loadSettings() {
    try {
      const response = await sendMessage({ action: 'getSettings' });
      if (response?.settings) {
        populateSettings(response.settings);
      }
    } catch (e) {
      console.error('Load settings error:', e);
    }
  }

  function populateSettings(settings) {
    const inputs = document.querySelectorAll('[data-setting]');
    inputs.forEach(input => {
      const path = input.dataset.setting.split('.');
      let value = settings;
      for (const key of path) {
        value = value?.[key];
      }
      if (value === undefined || value === null) return;

      if (input.type === 'checkbox') {
        input.checked = value;
      } else {
        input.value = value;
      }
    });
  }

  function collectSettings() {
    const settings = { general: {}, download: {}, advanced: {} };
    const inputs = document.querySelectorAll('[data-setting]');
    inputs.forEach(input => {
      const path = input.dataset.setting.split('.');
      if (path.length !== 2) return;
      const [section, key] = path;
      if (!settings[section]) return;

      if (input.type === 'checkbox') {
        settings[section][key] = input.checked;
      } else if (input.type === 'number') {
        settings[section][key] = parseInt(input.value) || 0;
      } else {
        settings[section][key] = input.value;
      }
    });
    return settings;
  }

  /* ====== IMAGE UPLOAD HELPERS ====== */
  function setupImageUpload(zone, fileInput, previewGrid, storeKey) {
    zone.addEventListener('click', () => fileInput.click());

    zone.addEventListener('dragover', (e) => {
      e.preventDefault();
      zone.classList.add('dragover');
    });

    zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));

    zone.addEventListener('drop', (e) => {
      e.preventDefault();
      zone.classList.remove('dragover');
      handleImageFiles(e.dataTransfer.files, previewGrid, storeKey);
    });

    fileInput.addEventListener('change', () => {
      handleImageFiles(fileInput.files, previewGrid, storeKey);
      fileInput.value = '';
    });
  }

  async function handleImageFiles(files, previewGrid, storeKey) {
    for (const file of files) {
      if (!file.type.startsWith('image/')) continue;
      try {
        const dataUrl = await fileToDataURL(file);
        imageStores[storeKey].push({ name: file.name, dataUrl });
      } catch (e) {
        console.error('Image read error:', e);
      }
    }
    renderImagePreviews(previewGrid, storeKey);
  }

  function renderImagePreviews(previewGrid, storeKey) {
    const images = imageStores[storeKey];
    previewGrid.innerHTML = images.map((img, index) => `
      <div class="image-preview-item">
        <img src="${img.dataUrl}" alt="${img.name}">
        <button class="remove-btn" data-store="${storeKey}" data-index="${index}" title="Remove">✕</button>
      </div>
    `).join('');

    previewGrid.querySelectorAll('.remove-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const store = btn.dataset.store;
        const index = parseInt(btn.dataset.index);
        imageStores[store].splice(index, 1);
        renderImagePreviews(previewGrid, store);
      });
    });
  }

  /* ====== QUEUE SUBMISSION HELPERS ====== */
  async function addPromptsToQueue(type, text, settings, startNow = false) {
    const prompts = parsePrompts(text);
    if (prompts.length === 0) {
      showToast('Please enter at least one prompt', 'warning');
      return;
    }

    const tasks = prompts.map(prompt => ({
      type,
      prompt,
      settings
    }));

    const response = await sendMessage({ action: 'addToQueue', tasks });
    if (response?.success) {
      showToast(`${prompts.length} task(s) added to queue`, 'success');
      if (startNow) {
        await sendMessage({ action: 'startQueue' });
        showToast('Queue started', 'success');
      }
      navigateTo('queue');
    } else {
      showToast('Failed to add tasks', 'error');
    }
  }

  async function addImageTasksToQueue(type, storeKey, startNow = false) {
    const images = imageStores[storeKey];
    if (images.length === 0) {
      showToast('Please upload at least one image', 'warning');
      return;
    }

    const promptsTextId = storeKey === 'i2v' ? 'i2v-prompts' : 'i2i-prompts';
    const promptsText = document.getElementById(promptsTextId)?.value || '';
    const prompts = parsePrompts(promptsText);

    const modelId = storeKey === 'i2v' ? 'i2v-model' : null;
    const model = modelId ? document.getElementById(modelId)?.value : null;
    const aspectId = storeKey === 'i2i' ? 'i2i-aspect' : null;
    const aspect = aspectId ? document.getElementById(aspectId)?.value : null;

    const tasks = images.map((img, index) => ({
      type,
      prompt: prompts[index] || prompts[0] || '',
      images: [img.dataUrl],
      settings: {
        model: model || 'veo-3.1-fast',
        aspectRatio: aspect || '16:9',
        frameType: storeKey === 'i2v' ? document.getElementById('i2v-frame-type')?.value : undefined
      }
    }));

    const response = await sendMessage({ action: 'addToQueue', tasks });
    if (response?.success) {
      showToast(`${tasks.length} task(s) added to queue`, 'success');
      imageStores[storeKey] = [];
      const gridId = `${storeKey}-preview-grid`;
      document.getElementById(gridId).innerHTML = '';

      if (startNow) {
        await sendMessage({ action: 'startQueue' });
        showToast('Queue started', 'success');
      }
      navigateTo('queue');
    } else {
      showToast('Failed to add tasks', 'error');
    }
  }

  async function addComponentTasksToQueue(startNow = false) {
    const images = imageStores['c2v'];
    if (images.length === 0) {
      showToast('Please upload at least one character image', 'warning');
      return;
    }

    const promptsText = document.getElementById('c2v-prompts')?.value || '';
    const prompts = parsePrompts(promptsText);

    if (prompts.length === 0) {
      showToast('Please enter at least one scene prompt', 'warning');
      return;
    }

    const model = document.getElementById('c2v-model')?.value || 'veo-3.1-fast';
    const imageDataUrls = images.map(img => img.dataUrl);

    const tasks = prompts.map(prompt => ({
      type: 'components-to-video',
      prompt,
      images: imageDataUrls,
      settings: { model }
    }));

    const response = await sendMessage({ action: 'addToQueue', tasks });
    if (response?.success) {
      showToast(`${tasks.length} task(s) added to queue`, 'success');
      if (startNow) {
        await sendMessage({ action: 'startQueue' });
        showToast('Queue started', 'success');
      }
      navigateTo('queue');
    } else {
      showToast('Failed to add tasks', 'error');
    }
  }

  /* ====== UTILITY FUNCTIONS ====== */
  function sendMessage(message) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(message, (response) => {
          if (chrome.runtime.lastError) {
            console.warn('Message error:', chrome.runtime.lastError.message);
            resolve(null);
          } else {
            resolve(response);
          }
        });
      } catch (e) {
        console.error('SendMessage exception:', e);
        resolve(null);
      }
    });
  }

  function parsePrompts(text) {
    if (!text || !text.trim()) return [];
    return text.split(/\n\s*\n/).map(p => p.trim()).filter(p => p.length > 0);
  }

  function loadTextFile(file, textarea, countEl) {
    const reader = new FileReader();
    reader.onload = (e) => {
      textarea.value = e.target.result;
      const prompts = parsePrompts(e.target.result);
      countEl.textContent = `${prompts.length} prompt(s) loaded from file`;
      showToast(`Loaded ${prompts.length} prompt(s) from file`, 'success');
    };
    reader.readAsText(file);
  }

  function fileToDataURL(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  function readFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target.result);
      reader.onerror = reject;
      reader.readAsText(file);
    });
  }

  function truncate(str, max = 50) {
    if (!str) return '';
    return str.length > max ? str.substring(0, max - 3) + '...' : str;
  }

  function formatTime(timestamp) {
    if (!timestamp) return '';
    return new Date(timestamp).toLocaleTimeString('en-US', {
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
  }

  function getStatusBadgeHTML(status) {
    const classes = {
      pending: 'badge-pending',
      running: 'badge-running',
      completed: 'badge-completed',
      failed: 'badge-failed',
      retrying: 'badge-retrying',
      paused: 'badge-paused'
    };
    return `<span class="badge ${classes[status] || 'badge-pending'}">${status}</span>`;
  }

  function formatLogEntry(log) {
    const icons = {
      success: '✅', failure: '❌', retry: '🔄', download: '⬇️',
      automation: '⚙️', info: 'ℹ️', warning: '⚠️', error: '🛑'
    };
    const colors = {
      success: '#4ade80', failure: '#f87171', retry: '#fb923c', download: '#60a5fa',
      automation: '#a78bfa', info: '#94a3b8', warning: '#facc15', error: '#ef4444'
    };
    const icon = icons[log.type] || icons.info;
    const color = colors[log.type] || colors.info;
    const time = formatTime(log.timestamp);

    return `
      <div class="log-entry">
        <span class="log-icon">${icon}</span>
        <div style="flex:1;min-width:0;">
          <div style="display:flex;align-items:center;gap:6px;">
            <span class="log-type" style="color:${color};">${log.type}</span>
            <span class="log-time">${time}</span>
          </div>
          <div class="log-message">${log.message || ''}</div>
        </div>
      </div>`;
  }

  /* ====== TOAST NOTIFICATIONS ====== */
  function showToast(message, type = 'info', duration = 3000) {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.style.cssText = 'position:fixed;top:8px;right:8px;z-index:9999;display:flex;flex-direction:column;gap:6px;max-width:280px;pointer-events:none;';
      document.body.appendChild(container);
    }

    const colors = {
      success: 'linear-gradient(135deg, #059669, #10b981)',
      error: 'linear-gradient(135deg, #dc2626, #ef4444)',
      warning: 'linear-gradient(135deg, #d97706, #f59e0b)',
      info: 'linear-gradient(135deg, #4f46e5, #6366f1)'
    };

    const toast = document.createElement('div');
    toast.style.cssText = `
      background: ${colors[type] || colors.info};
      color: white;
      padding: 10px 14px;
      border-radius: 10px;
      font-size: 12px;
      font-weight: 500;
      box-shadow: 0 8px 25px rgba(0,0,0,0.3);
      transform: translateX(120%);
      transition: transform 0.3s ease;
      pointer-events: auto;
      font-family: inherit;
    `;
    toast.textContent = message;
    container.appendChild(toast);

    requestAnimationFrame(() => {
      toast.style.transform = 'translateX(0)';
    });

    setTimeout(() => {
      toast.style.transform = 'translateX(120%)';
      setTimeout(() => {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 300);
    }, duration);
  }

})();
