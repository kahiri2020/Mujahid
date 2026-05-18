/* ===== FlowMaster AI - Redesigned Popup JS ===== */
(function() {
  'use strict';

  /* ---- State ---- */
  let currentTab = 'control';
  let currentMode = 'text-to-video';
  let uploadedImages = [];
  let promptQueue = [];
  let isRunning = false;
  let activeFilter = 'all';
  let logs = [];

  /* ---- DOM Ready ---- */
  document.addEventListener('DOMContentLoaded', init);

  function init() {
    setupTabs();
    setupModeButtons();
    setupPromptTabs();
    setupUploadZones();
    setupToggles();
    setupSteppers();
    setupBottomActions();
    setupQueueControls();
    setupLogFilters();
    loadSettings();
    checkConnection();
    updateModeVisibility();
  }

  /* ===== TAB NAVIGATION ===== */
  function setupTabs() {
    document.querySelectorAll('.tab-btn').forEach(function(btn) {
      btn.addEventListener('click', function() {
        var tab = this.getAttribute('data-tab');
        switchTab(tab);
      });
    });
  }

  function switchTab(tab) {
    currentTab = tab;
    document.querySelectorAll('.tab-btn').forEach(function(b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === tab);
    });
    document.querySelectorAll('.tab-content').forEach(function(c) {
      c.classList.toggle('active', c.id === 'tab-' + tab);
    });
    if (tab === 'queue') refreshQueueTab();
    if (tab === 'logs') refreshLogs();
  }

  /* ===== MODE BUTTONS ===== */
  function setupModeButtons() {
    document.querySelectorAll('.mode-btn').forEach(function(btn) {
      btn.addEventListener('click', function() {
        currentMode = this.getAttribute('data-mode');
        document.querySelectorAll('.mode-btn').forEach(function(b) {
          b.classList.toggle('active', b.getAttribute('data-mode') === currentMode);
        });
        updateModeVisibility();
      });
    });
  }

  function updateModeVisibility() {
    var needsImages = ['frame-to-video', 'ingredients-to-video', 'image-to-image'];
    var showUpload = needsImages.indexOf(currentMode) !== -1;
    var uploadSec = document.getElementById('image-upload-section');
    var maxImgSec = document.getElementById('max-images-section');
    if (uploadSec) uploadSec.style.display = showUpload ? '' : 'none';
    if (maxImgSec) maxImgSec.style.display = showUpload ? '' : 'none';
  }

  /* ===== PROMPT SUB-TABS ===== */
  function setupPromptTabs() {
    document.querySelectorAll('.prompt-tab').forEach(function(btn) {
      btn.addEventListener('click', function() {
        var ptab = this.getAttribute('data-ptab');
        document.querySelectorAll('.prompt-tab').forEach(function(b) {
          b.classList.toggle('active', b.getAttribute('data-ptab') === ptab);
        });
        document.querySelectorAll('.prompt-tab-content').forEach(function(c) {
          c.classList.toggle('active', c.id === 'ptab-' + ptab);
        });
      });
    });
  }

  /* ===== UPLOAD ZONES ===== */
  function setupUploadZones() {
    var mainZone = document.getElementById('ctrl-upload-zone');
    var fileInput = document.getElementById('ctrl-file-input');
    var txtZone = document.getElementById('txt-upload-zone');
    var txtInput = document.getElementById('txt-file-input');
    var csvZone = document.getElementById('csv-upload-zone');
    var csvInput = document.getElementById('csv-file-input');

    if (mainZone && fileInput) {
      mainZone.addEventListener('click', function() { fileInput.click(); });
      mainZone.addEventListener('dragover', function(e) { e.preventDefault(); this.classList.add('dragover'); });
      mainZone.addEventListener('dragleave', function() { this.classList.remove('dragover'); });
      mainZone.addEventListener('drop', function(e) {
        e.preventDefault(); this.classList.remove('dragover');
        handleImageFiles(e.dataTransfer.files);
      });
      fileInput.addEventListener('change', function() { handleImageFiles(this.files); });
    }
    if (txtZone && txtInput) {
      txtZone.addEventListener('click', function() { txtInput.click(); });
      txtInput.addEventListener('change', function() { handleTxtFile(this.files[0]); });
    }
    if (csvZone && csvInput) {
      csvZone.addEventListener('click', function() { csvInput.click(); });
      csvInput.addEventListener('change', function() { handleCsvFile(this.files[0]); });
    }
  }

  function handleImageFiles(files) {
    Array.from(files).forEach(function(file) {
      if (file.size > 10 * 1024 * 1024) { showToast('File too large: ' + file.name, 'error'); return; }
      var reader = new FileReader();
      reader.onload = function(e) {
        uploadedImages.push({ name: file.name, data: e.target.result, file: file });
        renderImagePreviews();
      };
      reader.readAsDataURL(file);
    });
  }

  function renderImagePreviews() {
    var grid = document.getElementById('ctrl-preview-grid');
    if (!grid) return;
    grid.innerHTML = '';
    uploadedImages.forEach(function(img, i) {
      var item = document.createElement('div');
      item.className = 'preview-item';
      item.innerHTML = '<img src="' + img.data + '" class="preview-thumb" title="' + img.name + '">' +
                        '<button class="preview-remove" data-idx="' + i + '">&times;</button>';
      grid.appendChild(item);
    });
    grid.querySelectorAll('.preview-remove').forEach(function(btn) {
      btn.addEventListener('click', function() {
        uploadedImages.splice(parseInt(this.getAttribute('data-idx')), 1);
        renderImagePreviews();
      });
    });
  }

  function handleTxtFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function(e) {
      var textarea = document.getElementById('ctrl-prompts');
      if (textarea) textarea.value = e.target.result;
      document.querySelectorAll('.prompt-tab').forEach(function(b) {
        b.classList.toggle('active', b.getAttribute('data-ptab') === 'prompts');
      });
      document.querySelectorAll('.prompt-tab-content').forEach(function(c) {
        c.classList.toggle('active', c.id === 'ptab-prompts');
      });
      showToast('Loaded ' + file.name, 'success');
    };
    reader.readAsText(file);
  }

  function handleCsvFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function(e) {
      var lines = e.target.result.split('\n').filter(function(l) { return l.trim(); });
      var textarea = document.getElementById('ctrl-prompts');
      if (textarea) textarea.value = lines.join('\n\n');
      document.querySelectorAll('.prompt-tab').forEach(function(b) {
        b.classList.toggle('active', b.getAttribute('data-ptab') === 'prompts');
      });
      document.querySelectorAll('.prompt-tab-content').forEach(function(c) {
        c.classList.toggle('active', c.id === 'ptab-prompts');
      });
      showToast('Loaded ' + lines.length + ' prompts from ' + file.name, 'success');
    };
    reader.readAsText(file);
  }

  /* ===== TOGGLES ===== */
  function setupToggles() {
    document.querySelectorAll('[data-setting]').forEach(function(el) {
      el.addEventListener('change', function() { saveSettings(); });
    });
  }

  /* ===== STEPPERS ===== */
  function setupSteppers() {
    var retryMinus = document.getElementById('retry-minus');
    var retryPlus = document.getElementById('retry-plus');
    var retryInput = document.getElementById('set-retries');
    var intervalMinus = document.getElementById('interval-minus');
    var intervalPlus = document.getElementById('interval-plus');
    var intervalInput = document.getElementById('set-retry-interval');

    if (retryMinus && retryPlus && retryInput) {
      retryMinus.addEventListener('click', function() { stepValue(retryInput, -1); });
      retryPlus.addEventListener('click', function() { stepValue(retryInput, 1); });
    }
    if (intervalMinus && intervalPlus && intervalInput) {
      intervalMinus.addEventListener('click', function() { stepValue(intervalInput, -5); });
      intervalPlus.addEventListener('click', function() { stepValue(intervalInput, 5); });
    }
  }

  function stepValue(input, delta) {
    var val = parseInt(input.value) + delta;
    var min = parseInt(input.min);
    var max = parseInt(input.max);
    if (val < min) val = min;
    if (val > max) val = max;
    input.value = val;
    saveSettings();
  }

  /* ===== BOTTOM ACTION BAR ===== */
  function setupBottomActions() {
    var runBtn = document.getElementById('btn-run');
    var clearBtn = document.getElementById('btn-clear');
    var clearCacheBtn = document.getElementById('btn-clear-cache');
    var reportBtn = document.getElementById('btn-report-bug');

    if (runBtn) {
      runBtn.addEventListener('click', function() {
        if (isRunning) {
          stopAutomation();
        } else {
          startAutomation();
        }
      });
    }
    if (clearBtn) {
      clearBtn.addEventListener('click', function() {
        var textarea = document.getElementById('ctrl-prompts');
        if (textarea) textarea.value = '';
        uploadedImages = [];
        renderImagePreviews();
        showToast('Cleared', 'info');
      });
    }
    if (clearCacheBtn) {
      clearCacheBtn.addEventListener('click', function() {
        if (typeof chrome !== 'undefined' && chrome.storage) {
          chrome.storage.local.clear(function() { showToast('Cache cleared', 'success'); });
        } else {
          showToast('Cache cleared', 'success');
        }
      });
    }
    if (reportBtn) {
      reportBtn.addEventListener('click', function() {
        showToast('Bug report: use the Issues tab on GitHub', 'info');
      });
    }
  }

  /* ===== QUEUE CONTROLS ===== */
  function setupQueueControls() {
    var startBtn = document.getElementById('q-start-btn');
    var pauseBtn = document.getElementById('q-pause-btn');
    var resumeBtn = document.getElementById('q-resume-btn');
    var stopBtn = document.getElementById('q-stop-btn');
    var clearBtn = document.getElementById('q-clear-btn');

    if (startBtn) startBtn.addEventListener('click', function() { startAutomation(); });
    if (pauseBtn) pauseBtn.addEventListener('click', function() { pauseAutomation(); });
    if (resumeBtn) resumeBtn.addEventListener('click', function() { resumeAutomation(); });
    if (stopBtn) stopBtn.addEventListener('click', function() { stopAutomation(); });
    if (clearBtn) clearBtn.addEventListener('click', function() { clearCompletedTasks(); });
  }

  /* ===== LOG FILTERS ===== */
  function setupLogFilters() {
    document.querySelectorAll('.log-filter-btn').forEach(function(btn) {
      btn.addEventListener('click', function() {
        activeFilter = this.getAttribute('data-filter');
        document.querySelectorAll('.log-filter-btn').forEach(function(b) {
          b.classList.toggle('active', b.getAttribute('data-filter') === activeFilter);
        });
        refreshLogs();
      });
    });
  }

  /* ===== AUTOMATION ===== */
  function parsePrompts() {
    var textarea = document.getElementById('ctrl-prompts');
    if (!textarea || !textarea.value.trim()) return [];
    return textarea.value.split(/\n\s*\n/).map(function(p) { return p.trim(); }).filter(Boolean);
  }

  function startAutomation() {
    var prompts = parsePrompts();
    if (prompts.length === 0) { showToast('No prompts to process', 'error'); return; }

    isRunning = true;
    var runBtn = document.getElementById('btn-run');
    if (runBtn) { runBtn.textContent = 'Stop'; runBtn.classList.add('running'); }

    promptQueue = prompts.map(function(p, i) {
      return { id: Date.now() + i, prompt: p, status: 'pending', mode: currentMode, retries: 0 };
    });

    document.getElementById('progress-section').style.display = '';
    updateQueueCount();
    addLog('info', 'Started ' + prompts.length + ' tasks in ' + currentMode + ' mode');

    if (typeof chrome !== 'undefined' && chrome.runtime) {
      chrome.runtime.sendMessage({
        action: 'startQueue',
        tasks: promptQueue,
        settings: gatherSettings()
      });
    }

    processNextTask();
  }

  function stopAutomation() {
    isRunning = false;
    var runBtn = document.getElementById('btn-run');
    if (runBtn) { runBtn.textContent = 'Run'; runBtn.classList.remove('running'); }
    enableQueueButtons(false);
    addLog('info', 'Automation stopped');
    if (typeof chrome !== 'undefined' && chrome.runtime) {
      chrome.runtime.sendMessage({ action: 'stopQueue' });
    }
  }

  function pauseAutomation() {
    isRunning = false;
    var pauseBtn = document.getElementById('q-pause-btn');
    var resumeBtn = document.getElementById('q-resume-btn');
    if (pauseBtn) pauseBtn.disabled = true;
    if (resumeBtn) resumeBtn.disabled = false;
    addLog('info', 'Automation paused');
    if (typeof chrome !== 'undefined' && chrome.runtime) {
      chrome.runtime.sendMessage({ action: 'pauseQueue' });
    }
  }

  function resumeAutomation() {
    isRunning = true;
    var pauseBtn = document.getElementById('q-pause-btn');
    var resumeBtn = document.getElementById('q-resume-btn');
    if (pauseBtn) pauseBtn.disabled = false;
    if (resumeBtn) resumeBtn.disabled = true;
    addLog('info', 'Automation resumed');
    if (typeof chrome !== 'undefined' && chrome.runtime) {
      chrome.runtime.sendMessage({ action: 'resumeQueue' });
    }
    processNextTask();
  }

  function processNextTask() {
    if (!isRunning) return;
    var next = promptQueue.find(function(t) { return t.status === 'pending'; });
    if (!next) {
      var allDone = promptQueue.every(function(t) { return t.status === 'completed' || t.status === 'failed'; });
      if (allDone) {
        stopAutomation();
        addLog('success', 'All tasks completed');
        showToast('All tasks completed!', 'success');
      }
      return;
    }

    next.status = 'running';
    updateQueueCount();
    enableQueueButtons(true);
    refreshQueueTab();

    if (typeof chrome !== 'undefined' && chrome.runtime) {
      chrome.runtime.sendMessage({
        action: 'processTask',
        task: next,
        settings: gatherSettings(),
        images: currentMode !== 'text-to-video' && currentMode !== 'text-to-image' ? uploadedImages.map(function(img) { return img.data; }) : []
      }, function(response) {
        if (response && response.success) {
          next.status = 'completed';
          addLog('success', 'Completed: ' + next.prompt.substring(0, 50));
        } else {
          next.retries++;
          var maxRetries = parseInt(document.getElementById('set-retries').value) || 5;
          if (next.retries < maxRetries) {
            next.status = 'pending';
            addLog('error', 'Retrying (' + next.retries + '/' + maxRetries + '): ' + next.prompt.substring(0, 50));
          } else {
            next.status = 'failed';
            addLog('error', 'Failed: ' + next.prompt.substring(0, 50));
          }
        }
        updateProgress();
        updateQueueCount();
        refreshQueueTab();
        var delay = randomDelay();
        setTimeout(function() { processNextTask(); }, delay);
      });
    } else {
      setTimeout(function() {
        next.status = 'completed';
        addLog('success', 'Completed: ' + next.prompt.substring(0, 50));
        updateProgress();
        updateQueueCount();
        refreshQueueTab();
        processNextTask();
      }, 1000);
    }
  }

  function randomDelay() {
    var min = (parseInt(document.getElementById('ctrl-delay-min').value) || 10) * 1000;
    var max = (parseInt(document.getElementById('ctrl-delay-max').value) || 20) * 1000;
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function enableQueueButtons(running) {
    var pauseBtn = document.getElementById('q-pause-btn');
    var stopBtn = document.getElementById('q-stop-btn');
    if (pauseBtn) pauseBtn.disabled = !running;
    if (stopBtn) stopBtn.disabled = !running;
  }

  function clearCompletedTasks() {
    promptQueue = promptQueue.filter(function(t) { return t.status !== 'completed' && t.status !== 'failed'; });
    updateQueueCount();
    refreshQueueTab();
    showToast('Cleared completed tasks', 'info');
  }

  /* ===== QUEUE DISPLAY ===== */
  function updateQueueCount() {
    var active = promptQueue.filter(function(t) { return t.status === 'pending' || t.status === 'running'; }).length;
    var el = document.getElementById('ctrl-queue-count');
    if (el) el.textContent = active + ' active';
  }

  function updateProgress() {
    var total = promptQueue.length;
    if (total === 0) return;
    var done = promptQueue.filter(function(t) { return t.status === 'completed' || t.status === 'failed'; }).length;
    var pct = Math.round((done / total) * 100);
    var fill = document.getElementById('ctrl-progress-fill');
    var status = document.getElementById('ctrl-progress-status');
    var qFill = document.getElementById('q-progress-fill');
    if (fill) fill.style.width = pct + '%';
    if (qFill) qFill.style.width = pct + '%';
    if (status) status.textContent = done + '/' + total + ' (' + pct + '%)';
  }

  function refreshQueueTab() {
    var counts = { pending: 0, running: 0, completed: 0, failed: 0 };
    promptQueue.forEach(function(t) { if (counts[t.status] !== undefined) counts[t.status]++; });

    var pe = document.getElementById('q-pending');
    var ru = document.getElementById('q-running');
    var co = document.getElementById('q-completed');
    var fa = document.getElementById('q-failed');
    if (pe) pe.textContent = counts.pending + ' Pending';
    if (ru) ru.textContent = counts.running + ' Running';
    if (co) co.textContent = counts.completed + ' Done';
    if (fa) fa.textContent = counts.failed + ' Failed';

    var list = document.getElementById('queue-list');
    if (!list) return;
    if (promptQueue.length === 0) {
      list.innerHTML = '<div class="empty-state"><div class="empty-text">Queue is empty</div><div class="empty-hint-text">Add tasks from the Control tab</div></div>';
      return;
    }
    list.innerHTML = '';
    promptQueue.forEach(function(task) {
      var item = document.createElement('div');
      item.className = 'queue-item';
      item.innerHTML =
        '<div class="queue-item-status ' + task.status + '"></div>' +
        '<div class="queue-item-text" title="' + escapeHtml(task.prompt) + '">' + escapeHtml(task.prompt.substring(0, 60)) + '</div>' +
        '<div class="queue-item-actions">' +
          (task.status === 'failed' ? '<button class="queue-item-btn retry-btn" data-id="' + task.id + '" title="Retry">&#8635;</button>' : '') +
          '<button class="queue-item-btn delete-btn" data-id="' + task.id + '" title="Delete">&times;</button>' +
        '</div>';
      list.appendChild(item);
    });
    list.querySelectorAll('.retry-btn').forEach(function(btn) {
      btn.addEventListener('click', function() {
        var id = parseInt(this.getAttribute('data-id'));
        var task = promptQueue.find(function(t) { return t.id === id; });
        if (task) { task.status = 'pending'; task.retries = 0; refreshQueueTab(); }
      });
    });
    list.querySelectorAll('.delete-btn').forEach(function(btn) {
      btn.addEventListener('click', function() {
        var id = parseInt(this.getAttribute('data-id'));
        promptQueue = promptQueue.filter(function(t) { return t.id !== id; });
        updateQueueCount();
        refreshQueueTab();
      });
    });
  }

  /* ===== LOGGING ===== */
  function addLog(type, message) {
    var entry = { type: type, message: message, time: new Date().toLocaleTimeString() };
    logs.unshift(entry);
    if (logs.length > 200) logs.pop();
    if (currentTab === 'logs') refreshLogs();

    var preview = document.getElementById('ctrl-queue-preview');
    if (preview && type !== 'info') {
      preview.innerHTML = '<div style="font-size:11px;color:' + (type === 'error' ? 'var(--red)' : 'var(--accent)') + ';">' + escapeHtml(message) + '</div>';
    }
  }

  function refreshLogs() {
    var list = document.getElementById('logs-list');
    if (!list) return;
    var filtered = activeFilter === 'all' ? logs : logs.filter(function(l) { return l.type === activeFilter; });
    if (filtered.length === 0) {
      list.innerHTML = '<div class="empty-state"><div class="empty-text">No logs yet</div><div class="empty-hint-text">Activity logs will appear here</div></div>';
      return;
    }
    list.innerHTML = '';
    filtered.forEach(function(entry) {
      var el = document.createElement('div');
      el.className = 'log-entry';
      el.innerHTML =
        '<span class="log-time">' + entry.time + '</span>' +
        '<span class="log-type ' + entry.type + '">' + entry.type.toUpperCase() + '</span>' +
        '<span class="log-msg">' + escapeHtml(entry.message) + '</span>';
      list.appendChild(el);
    });
  }

  /* ===== SETTINGS ===== */
  function gatherSettings() {
    return {
      mode: currentMode,
      concurrent: parseInt(document.getElementById('ctrl-concurrent').value) || 1,
      delayMin: parseInt(document.getElementById('ctrl-delay-min').value) || 10,
      delayMax: parseInt(document.getElementById('ctrl-delay-max').value) || 20,
      maxImages: parseInt(document.getElementById('ctrl-max-images').value) || 1,
      outputs: parseInt(document.getElementById('ctrl-outputs').value) || 2,
      folder: document.getElementById('ctrl-folder').value || 'veo-folder-1',
      autoRename: document.getElementById('ctrl-auto-rename').checked,
      autoChar: document.getElementById('ctrl-auto-char').checked,
      model: (document.getElementById('set-model') || {}).value || 'veo-3.1-fast',
      imageModel: (document.getElementById('set-image-model') || {}).value || 'nano-banana-2',
      aspectRatio: (document.getElementById('set-aspect') || {}).value || '16:9',
      duration: (document.getElementById('set-duration') || {}).value || '8s',
      retryCount: parseInt((document.getElementById('set-retries') || {}).value) || 5,
      retryInterval: parseInt((document.getElementById('set-retry-interval') || {}).value) || 30,
      videoQuality: (document.getElementById('set-video-quality') || {}).value || '720p',
      imageQuality: (document.getElementById('set-image-quality') || {}).value || '2k',
      autoDownload: (document.getElementById('set-auto-download') || {}).checked !== false,
      organizeByFolder: (document.getElementById('set-organize-folder') || {}).checked !== false,
      humanDelays: (document.getElementById('set-human-delays') || {}).checked !== false,
      autoRetry: (document.getElementById('set-auto-retry') || {}).checked !== false,
      autoScrolling: (document.getElementById('set-auto-scroll') || {}).checked !== false,
      mutationSensitivity: (document.getElementById('set-mutation') || {}).value || 'medium'
    };
  }

  function saveSettings() {
    var settings = gatherSettings();
    if (typeof chrome !== 'undefined' && chrome.storage) {
      chrome.storage.local.set({ flowmaster_settings: settings });
    }
  }

  function loadSettings() {
    if (typeof chrome !== 'undefined' && chrome.storage) {
      chrome.storage.local.get('flowmaster_settings', function(data) {
        if (data && data.flowmaster_settings) {
          applySettings(data.flowmaster_settings);
        }
      });
    }
  }

  function applySettings(s) {
    if (!s) return;
    setVal('ctrl-concurrent', s.concurrent);
    setVal('ctrl-delay-min', s.delayMin);
    setVal('ctrl-delay-max', s.delayMax);
    setVal('ctrl-max-images', s.maxImages);
    setVal('ctrl-outputs', s.outputs);
    setVal('ctrl-folder', s.folder);
    setChecked('ctrl-auto-rename', s.autoRename);
    setChecked('ctrl-auto-char', s.autoChar);
    setVal('set-model', s.model);
    setVal('set-image-model', s.imageModel);
    setVal('set-aspect', s.aspectRatio);
    setVal('set-duration', s.duration);
    setVal('set-retries', s.retryCount);
    setVal('set-retry-interval', s.retryInterval);
    setVal('set-video-quality', s.videoQuality);
    setVal('set-image-quality', s.imageQuality);
    setChecked('set-auto-download', s.autoDownload);
    setChecked('set-organize-folder', s.organizeByFolder);
    setChecked('set-human-delays', s.humanDelays);
    setChecked('set-auto-retry', s.autoRetry);
    setChecked('set-auto-scroll', s.autoScrolling);
    setVal('set-mutation', s.mutationSensitivity);
    if (s.mode) {
      currentMode = s.mode;
      document.querySelectorAll('.mode-btn').forEach(function(b) {
        b.classList.toggle('active', b.getAttribute('data-mode') === currentMode);
      });
      updateModeVisibility();
    }
  }

  function setVal(id, val) { var el = document.getElementById(id); if (el && val !== undefined) el.value = val; }
  function setChecked(id, val) { var el = document.getElementById(id); if (el && val !== undefined) el.checked = val; }

  /* ===== CONNECTION CHECK ===== */
  function checkConnection() {
    if (typeof chrome !== 'undefined' && chrome.tabs) {
      chrome.tabs.query({ active: true, currentWindow: true }, function(tabs) {
        var tab = tabs[0];
        var connected = tab && tab.url && tab.url.indexOf('labs.google') !== -1;
        setConnectionStatus(connected);
      });
    } else {
      setConnectionStatus(false);
    }
  }

  function setConnectionStatus(connected) {
    var dot = document.getElementById('status-dot');
    var text = document.getElementById('connection-text');
    var badge = document.getElementById('connection-badge');
    if (connected) {
      if (dot) dot.style.background = 'var(--accent)';
      if (text) text.textContent = 'Connected';
      if (badge) badge.style.background = 'var(--accent-dim)';
    } else {
      if (dot) { dot.style.background = 'var(--text-muted)'; dot.style.animation = 'none'; }
      if (text) text.textContent = 'Not Connected';
      if (badge) badge.style.background = 'var(--bg-input)';
      if (text) text.style.color = 'var(--text-muted)';
    }
  }

  /* ===== TOAST ===== */
  function showToast(msg, type) {
    var container = document.querySelector('.toast-container');
    if (!container) {
      container = document.createElement('div');
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    var toast = document.createElement('div');
    toast.className = 'toast ' + (type || 'info');
    toast.textContent = msg;
    container.appendChild(toast);
    setTimeout(function() { toast.remove(); }, 3000);
  }

  /* ===== UTILS ===== */
  function escapeHtml(str) {
    var div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  /* ===== MESSAGE LISTENER ===== */
  if (typeof chrome !== 'undefined' && chrome.runtime) {
    chrome.runtime.onMessage.addListener(function(msg) {
      if (msg.action === 'taskUpdate' && msg.task) {
        var task = promptQueue.find(function(t) { return t.id === msg.task.id; });
        if (task) {
          task.status = msg.task.status;
          updateProgress();
          updateQueueCount();
          refreshQueueTab();
          if (msg.task.status === 'completed') addLog('success', 'Completed: ' + task.prompt.substring(0, 50));
          if (msg.task.status === 'failed') addLog('error', 'Failed: ' + task.prompt.substring(0, 50));
        }
      }
      if (msg.action === 'log') {
        addLog(msg.type || 'info', msg.message || '');
      }
    });
  }

})();
