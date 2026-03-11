const idleView = document.getElementById('idleView');
const captureView = document.getElementById('captureView');
const toggleButton = document.getElementById('toggle');
const captureToggleButton = document.getElementById('captureToggle');
const saveNowButton = document.getElementById('saveNow');
const clearRecordsButton = document.getElementById('clearRecords');
const captureOrb = document.getElementById('captureOrb');
const keywordText = document.getElementById('keywordText');
const activityFeed = document.getElementById('activityFeed');
const savedCount = document.getElementById('savedCount');
const joblistSeen = document.getElementById('joblistSeen');
const detailSeen = document.getElementById('detailSeen');
const statusText = document.getElementById('statusText');
const aboutInfo = document.getElementById('aboutInfo');

let lastStatus = null;

function setupAboutInfo() {
  if (!aboutInfo || !chrome.runtime?.getManifest) return;
  const manifest = chrome.runtime.getManifest();
  aboutInfo.textContent = `${manifest.name} v${manifest.version} · 作者 小龙`;
}

async function sendMessage(message) {
  return chrome.runtime.sendMessage(message);
}

async function queryActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab || null;
}

function isZhipinUrl(urlString) {
  if (!urlString) return false;
  try {
    const { hostname } = new URL(urlString);
    return hostname === 'zhipin.com' || hostname.endsWith('.zhipin.com');
  } catch (_error) {
    return false;
  }
}

function notifyRequiresZhipinPage() {
  const tip = '请先打开 zhipin.com 页面，再开始采集。';
  alert(tip);
}

async function ensureCanEnableCapture() {
  const tab = await queryActiveTab();
  if (tab?.id && isZhipinUrl(tab.url)) return true;
  notifyRequiresZhipinPage();
  return false;
}

async function queryActiveBossPageContext() {
  const tab = await queryActiveTab();
  if (!tab?.id || !isZhipinUrl(tab.url)) {
    return { keyword: '' };
  }

  try {
    const response = await chrome.tabs.sendMessage(tab.id, { type: 'GET_PAGE_CONTEXT' });
    if (response?.ok) {
      return response.context || { keyword: '' };
    }
  } catch (_error) {}

  try {
    const url = new URL(tab.url);
    return { keyword: url.searchParams.get('query') || '' };
  } catch (_error) {
    return { keyword: '' };
  }
}

async function syncPageContext() {
  const context = await queryActiveBossPageContext();
  const response = await sendMessage({ type: 'SYNC_PAGE_CONTEXT', context });
  return response?.status || null;
}

async function reloadActiveBossTab() {
  const tab = await queryActiveTab();
  if (!tab?.id || !isZhipinUrl(tab.url)) {
    return;
  }

  await chrome.tabs.reload(tab.id);
}

async function downloadJsonSnapshot(payload, filename) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  );

  try {
    await chrome.downloads.download({
      url,
      filename,
      saveAs: true,
      conflictAction: 'uniquify',
    });
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

function hasGroupedPayloadContent(payload) {
  if (!Array.isArray(payload)) return false;
  return payload.some((group) => group.raw.length > 0 || group.extracted.length > 0);
}

function makeButtonIcon(icon) {
  if (icon === 'pause') {
    return `
      <span class="button-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none">
          <path d="M7 6h3v12H7zM14 6h3v12h-3z" fill="currentColor" />
        </svg>
      </span>
    `;
  }

  return `
    <span class="button-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none">
        <path d="M8 6.5v11l9-5.5-9-5.5Z" fill="currentColor" />
      </svg>
    </span>
  `;
}

function setToggleButton(button, enabled) {
  const label = enabled ? '暂停采集' : '开始采集';
  if (button.classList.contains('control-button')) {
    button.innerHTML = `${makeButtonIcon(enabled ? 'pause' : 'play')}<span class="control-label">${label}</span>`;
    button.setAttribute('aria-label', label);
    button.title = label;
  } else {
    button.innerHTML = `${makeButtonIcon(enabled ? 'pause' : 'play')}<span class="button-label">${label}</span>`;
  }
  button.classList.toggle('is-stop', enabled);
}

function appendActivity(kind, text) {
  const item = document.createElement('li');
  item.className = `activity-item activity-${kind}`;
  item.textContent = `${new Date().toLocaleTimeString()} · ${text}`;

  const placeholder = activityFeed.querySelector('.activity-placeholder');
  if (placeholder) placeholder.remove();
  activityFeed.prepend(item);

  while (activityFeed.children.length > 6) {
    activityFeed.removeChild(activityFeed.lastElementChild);
  }
}

function ensureActivityPlaceholder() {
  if (activityFeed.children.length > 0) return;
  const item = document.createElement('li');
  item.className = 'activity-placeholder';
  item.textContent = '等待新的采集事件…';
  activityFeed.appendChild(item);
}

function syncActivityFeed(status) {
  if (!lastStatus) {
    if (status.savedCount > 0) appendActivity('saved', `已保存 ${status.savedCount} 条职位`);
    if (status.joblistSeen > 0) appendActivity('joblist', `列表接口已响应 ${status.joblistSeen} 次`);
    if (status.detailSeen > 0) appendActivity('detail', `详情接口已响应 ${status.detailSeen} 次`);
    ensureActivityPlaceholder();
    return;
  }

  const savedCountDelta = status.savedCount - (lastStatus.savedCount || 0);
  const joblistSeenDelta = status.joblistSeen - (lastStatus.joblistSeen || 0);
  const detailSeenDelta = status.detailSeen - (lastStatus.detailSeen || 0);

  if (savedCountDelta > 0) appendActivity('saved', `新保存 ${savedCountDelta} 条职位`);
  if (joblistSeenDelta > 0) appendActivity('joblist', `列表接口新增 ${joblistSeenDelta} 次响应`);
  if (detailSeenDelta > 0) appendActivity('detail', `详情接口新增 ${detailSeenDelta} 次响应`);

  ensureActivityPlaceholder();
}

function render(status) {
  const enabled = Boolean(status.enabled);
  const hasContent = (status.savedCount || 0) > 0;
  const hasEnteredCaptureView = Boolean(status.hasEnteredCaptureView);
  const shouldShowCaptureView = hasEnteredCaptureView || enabled;

  syncActivityFeed(status);

  idleView.hidden = shouldShowCaptureView;
  captureView.hidden = !shouldShowCaptureView;
  captureOrb.hidden = !enabled;
  saveNowButton.hidden = !shouldShowCaptureView || !hasContent;
  clearRecordsButton.hidden = !shouldShowCaptureView;

  setToggleButton(toggleButton, enabled);
  setToggleButton(captureToggleButton, enabled);

  keywordText.textContent = status.keyword || '未识别';
  savedCount.textContent = String(status.savedCount || 0);
  joblistSeen.textContent = String(status.joblistSeen || 0);
  detailSeen.textContent = String(status.detailSeen || 0);
  statusText.textContent = enabled
    ? '正在监听页面里的职位请求'
    : '已暂停采集，保留当前表格内容';

  lastStatus = status;
}

async function refresh() {
  const syncedStatus = await syncPageContext();
  if (syncedStatus) {
    render(syncedStatus);
    return;
  }
  const response = await sendMessage({ type: 'GET_STATUS' });
  if (response?.ok) render(response.status);
}

async function setEnabled(nextEnabled) {
  if (nextEnabled) {
    const canEnable = await ensureCanEnableCapture();
    if (!canEnable) return;
    await reloadActiveBossTab();
  }

  const response = await sendMessage({
    type: 'SETTINGS_UPDATE',
    settings: {
      enabled: nextEnabled,
      hasEnteredCaptureView: true,
    },
  });
  if (response?.ok) {
    if (nextEnabled) {
      appendActivity('saved', '采集已启动，等待页面接口响应');
    } else {
      appendActivity('detail', '采集已暂停');
    }
    render(response.status);
  }
}

toggleButton.addEventListener('click', async () => {
  await syncPageContext();
  const current = await sendMessage({ type: 'GET_STATUS' });
  if (current?.ok) {
    await setEnabled(!current.status.enabled);
  }
});

captureToggleButton.addEventListener('click', async () => {
  await syncPageContext();
  const current = await sendMessage({ type: 'GET_STATUS' });
  if (current?.ok) {
    await setEnabled(!current.status.enabled);
  }
});

clearRecordsButton.addEventListener('click', async () => {
  await syncPageContext();
  const response = await sendMessage({ type: 'CLEAR_RECORDS' });
  if (response?.ok) {
    activityFeed.innerHTML = '';
    ensureActivityPlaceholder();
    appendActivity('detail', '已清空记录，开始新的空白表格');
    render(response.status);
  }
});

saveNowButton.addEventListener('click', async () => {
  const response = await sendMessage({ type: 'GET_EXPORT_SNAPSHOT' });
  if (!response?.ok) {
    appendActivity('detail', `保存失败：${response?.error || '无法获取导出数据'}`);
    return;
  }

  if (!hasGroupedPayloadContent(response.payload)) {
    appendActivity('detail', '当前还没有可保存的内容');
    return;
  }

  try {
    await downloadJsonSnapshot(response.payload, response.filename);
    appendActivity('saved', '已打开保存面板，请在 Finder 中选择位置');
  } catch (error) {
    appendActivity('detail', `保存失败：${error.message}`);
  }
});

refresh();
setInterval(refresh, 1000);
setupAboutInfo();
