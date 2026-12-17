const originalPageUrl = 'https://yoavfried.com/walking-distance'

function escapeAttribute(value) {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

export function renderPage(html, { basePath, publicOrigin, elections }) {
  const pageUrl = escapeAttribute(new URL(basePath, publicOrigin).href)
  return html
    .replace('<head>', '<head>\n  <base href="' + escapeAttribute(basePath) + '/">')
    .replaceAll(originalPageUrl, pageUrl)
    .replace('<script id="election-catalog" type="application/json"></script>',
      () => '<script id="election-catalog" type="application/json">' +
        JSON.stringify(elections).replaceAll('<', '\\u003c') + '</script>')
}
