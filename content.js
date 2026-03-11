const FLOATING_BALL_ID = 'boss-recorder-floating-ball';
const FLOATING_BALL_STYLE_ID = 'boss-recorder-floating-ball-style';

window.addEventListener('message', (event) => {
  if (event.source !== window) return;
  if (!event.data || event.data.source !== 'boss-recorder-page') return;
  chrome.runtime.sendMessage({
    type: 'CAPTURED_PAYLOAD',
    payload: event.data.payload,
  });
});

function getKeywordFromPage() {
  const url = new URL(window.location.href);
  const fromQuery = url.searchParams.get('query');
  if (fromQuery) return fromQuery.trim();

  const selectors = [
    'input[placeholder*="搜索"]',
    'input[placeholder*="职位"]',
    'input[name="query"]',
    '.search-input-box input',
    '.ipt-search',
  ];

  for (const selector of selectors) {
    const node = document.querySelector(selector);
    const value = node && 'value' in node ? String(node.value || '').trim() : '';
    if (value) return value;
  }

  return '';
}

function ensureFloatingBallStyle() {
  if (document.getElementById(FLOATING_BALL_STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = FLOATING_BALL_STYLE_ID;
  style.textContent = `
    #${FLOATING_BALL_ID} {
      position: fixed;
      right: 20px;
      bottom: 24px;
      z-index: 2147483647;
      display: inline-flex;
      align-items: stretch;
      gap: 8px;
      min-width: 176px;
      padding: 8px;
      border-radius: 999px;
      background: rgba(22, 12, 6, 0.92);
      color: #fff4ea;
      box-shadow: 0 18px 40px rgba(20, 7, 0, 0.28);
      backdrop-filter: blur(14px);
      font: 600 13px/1.1 -apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", sans-serif;
      letter-spacing: 0.02em;
      pointer-events: auto;
      transition: opacity 160ms ease, transform 160ms ease, background 160ms ease, box-shadow 160ms ease;
    }

    #${FLOATING_BALL_ID}[data-state="running"] {
      background: linear-gradient(135deg, rgba(255, 119, 20, 0.94), rgba(255, 88, 44, 0.94));
      box-shadow: 0 20px 44px rgba(255, 110, 36, 0.32);
    }

    #${FLOATING_BALL_ID}[data-state="paused"] {
      background: rgba(43, 25, 13, 0.92);
      color: #ffd9bd;
    }

    #${FLOATING_BALL_ID}[hidden] {
      opacity: 0;
      transform: translateY(6px);
    }

    #${FLOATING_BALL_ID} .boss-recorder-dot {
      width: 12px;
      height: 12px;
      border-radius: 999px;
      flex: 0 0 auto;
      background: currentColor;
      box-shadow: 0 0 0 0 rgba(255, 255, 255, 0.32);
    }

    #${FLOATING_BALL_ID}[data-state="running"] .boss-recorder-dot {
      animation: bossRecorderPulse 1.4s ease-out infinite;
    }

    #${FLOATING_BALL_ID} .boss-recorder-copy {
      display: flex;
      flex-direction: column;
      gap: 2px;
      align-items: flex-start;
    }

    #${FLOATING_BALL_ID} .boss-recorder-main {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
      flex: 1 1 auto;
      padding: 6px 8px;
      border: 0;
      border-radius: 999px;
      background: transparent;
      color: inherit;
      cursor: pointer;
    }

    #${FLOATING_BALL_ID} .boss-recorder-main:hover {
      background: rgba(255, 255, 255, 0.06);
    }

    #${FLOATING_BALL_ID} .boss-recorder-action {
      width: 42px;
      height: 42px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex: 0 0 auto;
      border: 0;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.12);
      color: inherit;
      cursor: pointer;
      transition: transform 120ms ease, background 120ms ease;
    }

    #${FLOATING_BALL_ID} .boss-recorder-action:hover {
      transform: scale(1.04);
      background: rgba(255, 255, 255, 0.18);
    }

    #${FLOATING_BALL_ID} .boss-recorder-action svg {
      width: 18px;
      height: 18px;
    }

    #${FLOATING_BALL_ID} .boss-recorder-label {
      font-size: 11px;
      opacity: 0.78;
      font-weight: 500;
    }

    #${FLOATING_BALL_ID} .boss-recorder-value {
      font-size: 13px;
      font-weight: 700;
    }

    #${FLOATING_BALL_ID} .boss-recorder-count {
      font-size: 11px;
      color: rgba(255, 244, 234, 0.78);
    }

    @keyframes bossRecorderPulse {
      0% {
        box-shadow: 0 0 0 0 rgba(255, 255, 255, 0.48);
      }
      70% {
        box-shadow: 0 0 0 12px rgba(255, 255, 255, 0);
      }
      100% {
        box-shadow: 0 0 0 0 rgba(255, 255, 255, 0);
      }
    }
  `;
  document.documentElement.appendChild(style);
}

function ensureFloatingBall() {
  ensureFloatingBallStyle();

  let ball = document.getElementById(FLOATING_BALL_ID);
  if (ball) return ball;

  ball = document.createElement('div');
  ball.id = FLOATING_BALL_ID;
  ball.dataset.state = 'paused';
  ball.innerHTML = `
    <button type="button" class="boss-recorder-main" aria-label="打开记录器">
      <span class="boss-recorder-dot" aria-hidden="true"></span>
      <span class="boss-recorder-copy">
        <span class="boss-recorder-label">BOSS 记录器</span>
        <span class="boss-recorder-value">已暂停</span>
        <span class="boss-recorder-count">已存 0 条</span>
      </span>
    </button>
    <button type="button" class="boss-recorder-action" aria-label="打开记录器" title="打开记录器">
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M7 7h10v10H7z" stroke="currentColor" stroke-width="1.8" />
        <path d="M10 10h8v8" stroke="currentColor" stroke-width="1.8" />
      </svg>
    </button>
  `;

  const mainButton = ball.querySelector('.boss-recorder-main');
  const actionButton = ball.querySelector('.boss-recorder-action');

  mainButton?.addEventListener('click', async () => {
    try {
      await chrome.runtime.sendMessage({ type: 'OPEN_RECORDER_POPUP' });
    } catch (_error) {}
  });

  actionButton?.addEventListener('click', async (event) => {
    event.stopPropagation();
    try {
      const messageType = ball.dataset.state === 'running'
        ? 'PAUSE_CAPTURE_AND_OPEN_POPUP'
        : 'OPEN_RECORDER_POPUP';
      await chrome.runtime.sendMessage({ type: messageType });
      await refreshFloatingBall();
    } catch (_error) {}
  });

  const mount = document.body || document.documentElement;
  mount.appendChild(ball);
  return ball;
}

function makeFloatingActionIcon(enabled) {
  if (enabled) {
    return `
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M7 6h3v12H7zM14 6h3v12h-3z" fill="currentColor" />
      </svg>
    `;
  }

  return `
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M7 7h10v10H7z" stroke="currentColor" stroke-width="1.8" />
      <path d="M10 10h8v8" stroke="currentColor" stroke-width="1.8" />
    </svg>
  `;
}

function renderFloatingBall(status) {
  const ball = ensureFloatingBall();
  const enabled = Boolean(status?.enabled);
  const valueNode = ball.querySelector('.boss-recorder-value');
  const countNode = ball.querySelector('.boss-recorder-count');
  const actionButton = ball.querySelector('.boss-recorder-action');
  const savedCount = Number(status?.savedCount || 0);

  ball.hidden = false;
  ball.dataset.state = enabled ? 'running' : 'paused';
  if (valueNode) {
    valueNode.textContent = enabled ? '采集中' : '已暂停';
  }
  if (countNode) {
    countNode.textContent = `已存 ${savedCount} 条`;
  }
  if (actionButton) {
    const actionLabel = enabled ? '暂停采集并打开记录器' : '打开记录器';
    actionButton.innerHTML = makeFloatingActionIcon(enabled);
    actionButton.setAttribute('aria-label', actionLabel);
    actionButton.title = actionLabel;
  }
}

async function refreshFloatingBall() {
  try {
    const response = await chrome.runtime.sendMessage({ type: 'GET_STATUS' });
    if (response?.ok) {
      renderFloatingBall(response.status);
    }
  } catch (_error) {}
}

function bootFloatingBall() {
  if (document.readyState === 'loading') {
    document.addEventListener(
      'DOMContentLoaded',
      () => {
        ensureFloatingBall();
        refreshFloatingBall();
      },
      { once: true }
    );
  } else {
    ensureFloatingBall();
    refreshFloatingBall();
  }

  setInterval(refreshFloatingBall, 1000);
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type !== 'GET_PAGE_CONTEXT') return undefined;
  sendResponse({
    ok: true,
    context: {
      keyword: getKeywordFromPage(),
      url: window.location.href,
    },
  });
  return true;
});

bootFloatingBall();
