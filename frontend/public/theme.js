// Runs before the page paints, so a saved dark theme never flashes white first.
// It is a separate file because the site's security policy blocks inline scripts.
;(function () {
  var saved = null
  try {
    saved = localStorage.getItem('lanework.theme')
  } catch (e) {
    // Storage is blocked: fall back to the system setting.
  }
  var dark =
    saved === 'dark' || (saved !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
})()
