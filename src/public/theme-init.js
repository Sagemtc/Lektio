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
    var a = localStorage.getItem('lektio_accent');
    if (
      a === 'ocean' ||
      a === 'amber' ||
      a === 'plum' ||
      a === 'crimson' ||
      a === 'slate'
    ) {
      document.documentElement.dataset.accent = a;
    } else {
      delete document.documentElement.dataset.accent;
    }
  } catch {
    // Ignore storage errors
  }
})();
