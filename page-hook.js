(function () {
  if (window.__bossRecorderInjected) return;
  window.__bossRecorderInjected = true;

  const matchers = [
    { kind: 'joblist', pattern: '/wapi/zpgeek/search/joblist.json' },
    { kind: 'detail', pattern: '/wapi/zpgeek/job/detail.json' },
  ];

  function detectKind(url) {
    const matched = matchers.find((item) => url.includes(item.pattern));
    return matched ? matched.kind : null;
  }

  function emit(kind, data) {
    window.postMessage(
      {
        source: 'boss-recorder-page',
        payload: { kind, data },
      },
      '*'
    );
  }

  function tryParse(kind, text) {
    try {
      emit(kind, JSON.parse(text));
    } catch (_error) {
      // Ignore non-JSON or incomplete bodies.
    }
  }

  const originalFetch = window.fetch;
  window.fetch = async function (...args) {
    const response = await originalFetch.apply(this, args);
    try {
      const url = String(args[0]?.url || args[0] || '');
      const kind = detectKind(url);
      if (kind) {
        const clone = response.clone();
        clone.text().then((text) => tryParse(kind, text));
      }
    } catch (_error) {}
    return response;
  };

  const originalOpen = XMLHttpRequest.prototype.open;
  const originalSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this.__bossRecorderUrl = String(url || '');
    return originalOpen.call(this, method, url, ...rest);
  };

  XMLHttpRequest.prototype.send = function (...args) {
    this.addEventListener('load', function () {
      const kind = detectKind(this.__bossRecorderUrl || '');
      if (!kind) return;
      tryParse(kind, this.responseText);
    });
    return originalSend.apply(this, args);
  };
})();
