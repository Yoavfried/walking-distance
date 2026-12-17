import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { initialLanguage, languageUrl, neutralBasemap, observeHeaderHeight } from '../ui.mjs'
import { renderPage } from './page.mjs'

function metadata(html, key) {
  return [...html.matchAll(/<meta\b[^>]*>/g)]
    .find(([tag]) => tag.includes('="' + key + '"'))?.[0].match(/\bcontent="([^"]*)"/)?.[1]
}

test('The yf. icons resolve locally in source and hosted pages, including a custom base path', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8')
  for (const [page, base] of [
    [html, 'https://example.com/source/'],
    [renderPage(html, { basePath: '/walking-distance', publicOrigin: 'https://maps.example', elections: [] }), 'https://maps.example/walking-distance/'],
    [renderPage(html, { basePath: '/custom-map', publicOrigin: 'https://maps.example', elections: [] }), 'https://maps.example/custom-map/'],
  ]) {
    const links = [...page.matchAll(/<link\b[^>]*>/g)].map(([tag]) => tag)
    for (const [rel, file] of [['icon', 'favicon.svg'], ['shortcut icon', 'favicon.ico'], ['apple-touch-icon', 'apple-touch-icon.png']]) {
      const link = links.find((tag) => tag.includes('rel="' + rel + '"'))
      const href = link?.match(/href="([^"]+)"/)?.[1]
      assert.equal(new URL(href, base).href, base + file + '?v=20261217')
    }
    assert.doesNotMatch(page, /data:image\/svg\+xml/)
  }
  assert.match(await readFile(new URL('../favicon.svg', import.meta.url), 'utf8'), /<title>yf\. — Yoav Fried<\/title>/)
  const ico = await readFile(new URL('../favicon.ico', import.meta.url))
  assert.equal(ico.readUInt16LE(2), 1)
  const apple = await readFile(new URL('../apple-touch-icon.png', import.meta.url))
  assert.equal(apple.toString('hex', 0, 8), '89504e470d0a1a0a')
  assert.equal(apple.readUInt32BE(16), 180)
  assert.equal(apple.readUInt32BE(20), 180)
})

test('Source and hosted pages share complete English metadata with one configured canonical URL', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8')
  const description = metadata(html, 'description')
  const image = 'https://yoavfried.com/social/walking-distance-v20261217b.png'
  for (const [page, url] of [
    [html, 'https://yoavfried.com/walking-distance'],
    [renderPage(html, { basePath: '/walking-distance', publicOrigin: 'https://yoavfried.com', elections: [] }), 'https://yoavfried.com/walking-distance'],
    [renderPage(html, { basePath: '/my-map', publicOrigin: 'https://maps.example', elections: [] }), 'https://maps.example/my-map'],
  ]) {
    assert.equal([...page.matchAll(/rel="canonical"/g)].length, 1)
    assert.ok(page.includes('<link rel="canonical" href="' + url + '">'))
    for (const prefix of ['og', 'twitter']) {
      assert.equal(metadata(page, prefix + ':title'), 'Walking Distance')
      assert.equal(metadata(page, prefix + ':description'), description)
      assert.equal(metadata(page, prefix + ':url'), url)
      assert.equal(metadata(page, prefix + ':image'), image)
      assert.equal(metadata(page, prefix + ':image:alt'), 'Walking Distance')
    }
    assert.equal(metadata(page, 'og:locale'), 'en_US')
    assert.equal(metadata(page, 'og:site_name'), 'Yoav Fried')
    assert.equal(metadata(page, 'og:type'), 'website')
    assert.equal(metadata(page, 'og:image:secure_url'), image)
    assert.equal(metadata(page, 'og:image:type'), 'image/png')
    assert.equal(metadata(page, 'og:image:width'), '1200')
    assert.equal(metadata(page, 'og:image:height'), '630')
    assert.equal(metadata(page, 'twitter:image:src'), image)
    assert.equal(metadata(page, 'twitter:card'), 'summary_large_image')
  }
  const hosted = renderPage(html, { basePath: '/my-map', publicOrigin: 'https://maps.example', elections: [{ id: 'K26', label: '</script>' }] })
  assert.match(hosted, /<base href="\/my-map\/">/)
  assert.match(hosted, /"label":"\\u003c\/script>"/)
})

test('Clean launches use English; only an explicit supported URL selects Hebrew', () => {
  for (const suffix of ['', '?election=K22', '?lang=en', '?lang=fr', '?lang=HE']) {
    assert.equal(initialLanguage('https://yoavfried.com/walking-distance' + suffix), 'en')
  }
  assert.equal(initialLanguage('https://yoavfried.com/walking-distance?election=K22&lang=he'), 'he')
})

test('Both language directions preserve the current election, other query state and fragment', () => {
  let url = new URL('https://yoavfried.com/walking-distance?election=K22&pin=34.7%2C32.0#results')
  for (const locale of ['he', 'en', 'he']) {
    url = languageUrl(url, locale)
    assert.equal(url.origin, 'https://yoavfried.com')
    assert.equal(url.pathname, '/walking-distance')
    assert.equal(url.searchParams.get('election'), 'K22')
    assert.equal(url.searchParams.get('pin'), '34.7,32.0')
    assert.equal(url.searchParams.get('lang'), locale)
    assert.equal(url.searchParams.getAll('lang').length, 1)
    assert.equal(url.hash, '#results')
  }
  assert.throws(() => languageUrl(url, 'fr'), /Unsupported language/)
})

test('The shared header keeps all three actions in order and election controls in a second row', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8')
  const header = html.match(/<header\b[^>]*data-map-header[\s\S]*?<\/header>/)[0]
  assert.match(html, /<html lang="en" dir="ltr">/)
  assert.match(html, /href="\.\/map-header\.css"/)
  assert.match(header, /data-map-header-primary/)
  assert.match(header, /<h1\b[^>]*data-map-header-title[^>]*>Walking Distance<\/h1>/)
  assert.deepEqual([...header.matchAll(/data-map-header-action="([^"]+)"/g)].map((match) => match[1]), ['home', 'source', 'language'])
  assert.match(header, /data-map-header-controls>\s*<select id="election"/)
  assert.doesNotMatch(header, /class="logo"/)
  assert.match(header, /aria-label="Switch to Hebrew"/)
  const css = await readFile(new URL('../map-header.css', import.meta.url), 'utf8')
  assert.match(css, /url\('\.\/map-header-manrope\.ttf'\)/)
  assert.ok((await readFile(new URL('../map-header-manrope.ttf', import.meta.url))).byteLength > 10_000)
  assert.match(await readFile(new URL('../map-header-font-OFL.txt', import.meta.url), 'utf8'), /SIL OPEN FONT LICENSE/)
})

test('Header measurement follows row wrapping and font changes without resize loops', async () => {
  let height = 121.2
  let notify
  let observed
  let disconnected = false
  let resize
  let mapResizes = 0
  const properties = new Map()
  const header = { getBoundingClientRect: () => ({ height }), ownerDocument: { fonts: { ready: Promise.resolve() } } }
  const viewport = {
    addEventListener: (event, callback) => { assert.equal(event, 'resize'); resize = callback },
    removeEventListener: (event, callback) => { assert.equal(event, 'resize'); assert.equal(callback, resize) },
  }
  class Observer {
    constructor(callback) { notify = callback }
    observe(element) { observed = element }
    disconnect() { disconnected = true }
  }
  const stop = observeHeaderHeight(header, {
    root: { style: { setProperty: (key, value) => properties.set(key, value) } },
    viewport, Observer, onResize: () => mapResizes++,
  })
  assert.equal(observed, header)
  assert.equal(properties.get('--header-height'), '122px')
  notify()
  await Promise.resolve()
  assert.equal(mapResizes, 1)
  height = 151.4
  notify()
  assert.equal(properties.get('--header-height'), '152px')
  assert.equal(mapResizes, 2)
  height = 130
  resize()
  assert.equal(properties.get('--header-height'), '130px')
  stop()
  height = 160
  notify()
  assert.equal(mapResizes, 3)
  assert.equal(disconnected, true)
})

test('Basemap chrome is neutral while retaining geometry, label expressions and visual hierarchy', () => {
  const style = {
    version: 8, sources: { basemap: { type: 'vector', url: 'https://tiles.example/data.json' } },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': '#183020' } },
      { id: 'water', type: 'fill', 'source-layer': 'water', paint: { 'fill-color': '#101a20', 'fill-opacity': 0.8 } },
      { id: 'buildings', type: 'fill', 'source-layer': 'building', paint: { 'fill-color': '#304030' } },
      { id: 'roads', type: 'line', 'source-layer': 'transportation', paint: { 'line-color': ['case', true, '#c7bb99', '#dddddd'], 'line-width': 2 } },
      { id: 'labels', type: 'symbol', 'source-layer': 'transportation_name', layout: { 'text-field': ['get', 'name'], 'text-size': 12 }, paint: { 'text-color': '#aabbcc' } },
    ],
  }
  const neutral = neutralBasemap(style)
  assert.equal(neutral.sources, style.sources)
  assert.deepEqual(neutral.layers.map(({ id }) => id), style.layers.map(({ id }) => id))
  assert.deepEqual(neutral.layers[4].layout, style.layers[4].layout)
  assert.equal(neutral.layers[1].paint['fill-opacity'], 0.8)
  assert.equal(neutral.layers[3].paint['line-width'], 2)
  assert.notEqual(neutral.layers[1].paint['fill-color'], neutral.layers[2].paint['fill-color'])
  for (const layer of neutral.layers) for (const [key, value] of Object.entries(layer.paint)) {
    if (key.endsWith('-color')) assert.match(value, /^#([0-9a-f]{2})\1\1$/i)
  }
  assert.equal(style.layers[0].paint['background-color'], '#183020')
})
