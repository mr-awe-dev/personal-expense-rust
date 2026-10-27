/* Terapkan mode tema sebelum paint pertama (anti-FOUC). Eksternal karena CSP
   `script-src 'self'` melarang inline script. Kunci harus sama dengan lib/theme.ts. */
(function () {
  try {
    var mode = localStorage.getItem('pet.theme') || 'system'
    var dark =
      mode === 'dark' ||
      (mode !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches)
    document.documentElement.classList.toggle('dark', dark)
  } catch (e) {
    /* localStorage diblokir — tetap light */
  }
})()
