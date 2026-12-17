// Presentation helpers; election snapshots, estimation and routing stay independent.
export function initialLanguage(href) {
  return new URL(href).searchParams.get('lang') === 'he' ? 'he' : 'en'
}

export function languageUrl(href, language) {
  if (language !== 'en' && language !== 'he') throw new Error('Unsupported language')
  const url = new URL(href)
  url.searchParams.set('lang', language)
  return url
}

export function neutralBasemap(style) {
  return {
    ...style,
    layers: style.layers.map((layer) => {
      const paint = { ...layer.paint }
      const category = layer['source-layer'] ?? layer.id
      const water = /water/.test(category)
      const building = /building/.test(category)
      const transportation = /transportation|road|bridge/.test(category)
      for (const property of Object.keys(paint)) {
        if (!property.endsWith('-color')) continue
        if (property === 'background-color') paint[property] = '#101010'
        else if (property.startsWith('fill')) paint[property] = water ? '#090909' : building ? '#2d2d2d' : '#1d1d1d'
        else if (property === 'line-color') paint[property] = water ? '#161616' : transportation ? '#484848' : '#414141'
        else if (property === 'circle-color') paint[property] = '#777777'
        else paint[property] = '#bdbdbd'
      }
      if (layer.type === 'symbol' && layer.layout?.['text-field']) {
        Object.assign(paint, {
          'text-color': category === 'transportation_name' ? '#bdbdbd' : '#e0e0e0',
          'text-halo-color': '#101010',
          'text-halo-width': category === 'transportation_name' ? 1.35 : 1.6,
          'text-halo-blur': 0.45,
        })
      }
      return { ...layer, paint }
    }),
  }
}

export function observeHeaderHeight(header, {
  root = document.documentElement,
  viewport = window,
  Observer = globalThis.ResizeObserver,
  onResize = () => {},
} = {}) {
  let lastHeight = 0
  let active = true
  const update = () => {
    if (!active) return
    const height = Math.ceil(header.getBoundingClientRect().height)
    if (height <= 0 || height === lastHeight) return
    lastHeight = height
    root.style.setProperty('--header-height', height + 'px')
    onResize()
  }
  const observer = Observer ? new Observer(update) : null
  observer?.observe(header)
  viewport.addEventListener('resize', update)
  header.ownerDocument?.fonts?.ready.then(update)
  update()
  return () => {
    active = false
    observer?.disconnect()
    viewport.removeEventListener('resize', update)
  }
}
