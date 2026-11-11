/* Terapkan mode tema sebelum paint pertama (anti-FOUC). Eksternal karena CSP
   `script-src 'self'` melarang inline script. Kunci harus sama dengan lib/theme.ts. */
(function () {
  try {
    var mode = localStorage.getItem('pet.theme') || 'system'
    var dark =
      mode === 'dark' ||
      (mode !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches)
    document.documentElement.classList.toggle('dark', dark)
    // Status bar iOS (mode standalone/PWA): "default" bikin status bar opak sehingga
    // halaman tidak bisa masuk ke bawah notch/Dynamic Island. "black-translucent"
    // membuat halaman tembus penuh ke status bar (teks status bar jadi putih).
    var statusBar = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')
    if (statusBar) statusBar.setAttribute('content', dark ? 'black-translucent' : 'default')
  } catch (e) {
    /* localStorage diblokir — tetap light */
  }
})()
