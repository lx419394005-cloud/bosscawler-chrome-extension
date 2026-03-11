importScripts('./shared/recorder-core.js');

const {
  createRecorderStateForKeyword,
  clearRecorderState,
  reduceCapturedPayload,
  buildDownloadPayload,
  buildDownloadFilename,
} = self.BossRecorderCore;

const STORAGE_KEY = 'bossRecorderState';
const SETTINGS_KEY = 'bossRecorderSettings';
const DEFAULT_EXPORT_FILENAME = 'boss_jobs_recorded.json';
let state = createRecorderStateForKeyword('');
let settings = {
  enabled: false,
  hasEnteredCaptureView: false,
};

async function loadState() {
  const data = await chrome.storage.local.get([STORAGE_KEY, SETTINGS_KEY]);
  if (data[STORAGE_KEY]) {
    state = data[STORAGE_KEY];
  }
  if (data[SETTINGS_KEY]) {
    settings = { ...settings, ...data[SETTINGS_KEY] };
  }
}

async function persistState() {
  await chrome.storage.local.set({
    [STORAGE_KEY]: state,
    [SETTINGS_KEY]: settings,
  });
}

function createExportSnapshot() {
  const payload = buildDownloadPayload(state, settings);
  const downloadFilename = buildDownloadFilename({ outputFilename: DEFAULT_EXPORT_FILENAME });
  return {
    payload,
    filename: downloadFilename,
  };
}

async function openRecorderPopup() {
  if (!chrome.action?.openPopup) {
    return false;
  }

  try {
    await chrome.action.openPopup();
    return true;
  } catch (_error) {
    return false;
  }
}

function getStatus() {
  return {
    enabled: settings.enabled,
    hasEnteredCaptureView: settings.hasEnteredCaptureView,
    keyword: state.currentKeyword || state.keyword || '',
    savedCount: state.stats?.savedCount || 0,
    joblistSeen: state.stats?.joblistSeen || 0,
    detailSeen: state.stats?.detailSeen || 0,
    lastSavedAt: state.stats?.lastSavedAt || null,
  };
}

chrome.runtime.onInstalled.addListener(() => {
  persistState();
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    if (message.type === 'GET_STATUS') {
      sendResponse({ ok: true, status: getStatus() });
      return;
    }

    if (message.type === 'SETTINGS_UPDATE') {
      settings = {
        ...settings,
        ...message.settings,
      };
      await persistState();
      sendResponse({ ok: true, status: getStatus() });
      return;
    }

    if (message.type === 'SYNC_PAGE_CONTEXT') {
      const keyword = String(message.context?.keyword || '').trim();
      if (keyword && keyword !== (state.currentKeyword || state.keyword || '')) {
        const keywordOrder = Array.isArray(state.keywordOrder) ? state.keywordOrder.slice() : [];
        if (!keywordOrder.includes(keyword)) {
          keywordOrder.push(keyword);
        }
        state = {
          ...state,
          currentKeyword: keyword,
          keywordOrder,
        };
        await persistState();
      }
      sendResponse({ ok: true, status: getStatus() });
      return;
    }

    if (message.type === 'GET_EXPORT_SNAPSHOT') {
      const snapshot = createExportSnapshot();
      sendResponse({
        ok: true,
        filename: snapshot.filename,
        payload: snapshot.payload,
      });
      return;
    }

    if (message.type === 'OPEN_RECORDER_POPUP') {
      const opened = await openRecorderPopup();
      sendResponse({ ok: true, opened, status: getStatus() });
      return;
    }

    if (message.type === 'CLEAR_RECORDS') {
      state = clearRecorderState(state);
      await persistState();
      sendResponse({ ok: true, status: getStatus() });
      return;
    }

    if (message.type === 'PAUSE_CAPTURE_AND_OPEN_POPUP') {
      settings = {
        ...settings,
        enabled: false,
        hasEnteredCaptureView: true,
      };
      await persistState();
      const opened = await openRecorderPopup();
      sendResponse({ ok: true, opened, status: getStatus() });
      return;
    }

    if (message.type === 'CAPTURED_PAYLOAD') {
      if (!settings.enabled) {
        sendResponse({ ok: true, ignored: true });
        return;
      }
      const nextState = reduceCapturedPayload(state, message.payload);
      state = nextState;
      await persistState();
      sendResponse({ ok: true, status: getStatus() });
      return;
    }

    sendResponse({ ok: false, error: 'Unknown message type' });
  })().catch((error) => {
    sendResponse({ ok: false, error: error.message });
  });

  return true;
});

loadState().catch((error) => {
  console.error('Failed to load recorder state', error);
});
