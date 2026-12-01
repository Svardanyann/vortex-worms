(function () {
  var TIMEOUT_MS = 5 * 60 * 1000;
  var KEY = 'vortex_mobile_away_at';

  function saveAwayTime() {
    try {
      localStorage.setItem(KEY, String(Date.now()));
    } catch (e) {}
  }

  function checkTimeoutOnReturn() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return;
      localStorage.removeItem(KEY);
      var awayAt = Number(raw);
      if (awayAt && Date.now() - awayAt >= TIMEOUT_MS) {
        var baseUrl = window.location.href.split('?')[0];
        window.location.replace(baseUrl + '?reload=' + Date.now());
      }
    } catch (e) {}
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) saveAwayTime();
    else checkTimeoutOnReturn();
  });

  window.addEventListener('pagehide', saveAwayTime);
  document.addEventListener('pause', saveAwayTime, false);
  document.addEventListener('resume', checkTimeoutOnReturn, false);

  function resetViewportAfterInput() {
    setTimeout(function () {
      try {
        window.scrollTo(0, 0);
        if (document.body) document.body.scrollTop = 0;
        if (document.documentElement) document.documentElement.scrollTop = 0;
        window.dispatchEvent(new Event('resize'));
      } catch (e) {}
    }, 120);
  }

  document.addEventListener('focusout', function (e) {
    var tag = e && e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea') {
      resetViewportAfterInput();
    }
  });
  document.addEventListener('focusin', function (e) {
    var tag = e && e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea') {
      try {
        window.scrollTo(0, 0);
      } catch (err) {}
    }
  });
})();