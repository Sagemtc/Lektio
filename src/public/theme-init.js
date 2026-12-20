(function () {
  try {
    var t = localStorage.getItem('lektio_theme');
    var m = document.querySelector('meta[name="color-scheme"]');
    if (t === 'light' || t === 'dark') {
      if (m) m.setAttribute('content', t);
      document.documentElement.dataset.theme = t;
    } else {
      if (m) m.setAttribute('content', 'light dark');
      delete document.documentElement.dataset.theme;
    }
  } catch {
    // Ignore storage errors
  }
})();
