'use strict';

import { initialLanguage, languageUrl, neutralBasemap, observeHeaderHeight, mapContextGeometry, basemapLabelPresentation, addOutsideMask } from './ui.mjs';

const $ = (id) => document.getElementById(id);
const strings = {
  en: {
    title: 'Walking Distance', electionLabel: 'Knesset election',
    walkTitle: (n) => n + '-minute walk', walkTime: 'Walking time', minutes: (n) => n + (n === 1 ? ' minute' : ' minutes'),
    home: 'Yoav Fried homepage', source: 'Walking Distance source code', osm: '© OpenStreetMap contributors',
    validVotes: 'Estimated valid votes', walkArea: 'Walk area', unit: 'km²',
    breakdown: 'Vote breakdown', estimates: 'Estimates', dotKey: '1 estimated vote',
    note: 'The results are inaccurate and are calculated based on ballot locations and statistical areas.',
    mapLabel: 'Walking area map', center: 'Use map center', coordinates: 'Pin coordinates',
    resultsLabel: 'Estimated election results', zoomIn: 'Zoom in', zoomOut: 'Zoom out',
    canvas: 'Israel map. Pan and use the Use map center button to set a point by keyboard.',
    calculating: 'Calculating the walk…', noVotes: 'No estimated votes from mapped areas in this walk.',
    loadingElection: 'Loading election results…', electionUnavailable: 'Could not load results for this election.',
    noRoute: 'No walking route was found here. Try a nearby street.',
    outside: 'Choose a starting point within the Israel map extent.',
    busy: 'The walking service is busy. Try again in a moment.',
    failed: 'Could not calculate this walk. Try again.',
    retry: 'Retry', showAll: (n) => 'Show all ' + n + ' parties', fewer: 'Show fewer parties',
  },
  he: {
    title: 'מרחק הליכה', electionLabel: 'בחירות לכנסת',
    walkTitle: (n) => n + ' דקות הליכה', walkTime: 'משך ההליכה', minutes: (n) => n + ' דקות',
    home: 'האתר של יואב פריד', source: 'קוד המקור של מרחק הליכה', osm: '© תורמי OpenStreetMap',
    validVotes: 'אומדן קולות כשרים', walkArea: 'שטח ההליכה', unit: 'קמ״ר',
    breakdown: 'התפלגות קולות', estimates: 'אומדנים', dotKey: 'קול אחד באומדן',
    note: 'התוצאות לא מדויקות ומחושבות על בסיס מיקומי קלפיות ואיזורים סטטיסטיים.',
    mapLabel: 'מפת אזור ההליכה', center: 'בחירה במרכז המפה', coordinates: 'קואורדינטות של הנקודה',
    resultsLabel: 'אומדן תוצאות הבחירות', zoomIn: 'הגדלה', zoomOut: 'הקטנה',
    canvas: 'מפת ישראל. לבחירה באמצעות המקלדת, הזיזו את המפה ולחצו על בחירה במרכז המפה.',
    calculating: 'מחשבים את אזור ההליכה…', noVotes: 'אין אומדן קולות מאזורים שמופו בטווח ההליכה הזה.',
    loadingElection: 'טוענים את תוצאות הבחירות…', electionUnavailable: 'לא ניתן לטעון את תוצאות הבחירות האלה.',
    noRoute: 'לא נמצא מסלול הליכה מכאן. נסו רחוב סמוך.',
    outside: 'בחרו נקודת התחלה בתחום המפה.',
    busy: 'שירות ההליכה עמוס. נסו שוב בעוד רגע.',
    failed: 'לא ניתן לחשב את אזור ההליכה. נסו שוב.',
    retry: 'ניסיון נוסף', showAll: (n) => 'הצגת כל ' + n + ' הרשימות', fewer: 'הצגת פחות רשימות',
  },
};
const pageUrl = new URL(location.href);
let language = initialLanguage(pageUrl);
const t = (key) => strings[language][key];
const asset = (path) => new URL(path, document.baseURI);
const elections = JSON.parse($('election-catalog').textContent);
const compactElections = matchMedia('(max-width: 360px)');
const mobileLayout = matchMedia('(max-width: 999px)');
function arrangeElectionControl() {
  const mobile = mobileLayout.matches;
  const header = document.querySelector('[data-walking-mobile-controls]');
  const sidebar = $('sidebar-controls');
  (mobile ? header : sidebar).append($('election'));
  header.hidden = !mobile;
  sidebar.hidden = mobile;
}
arrangeElectionControl();
mobileLayout.addEventListener('change', arrangeElectionControl);
const requestedElection = pageUrl.searchParams.get('election')?.toUpperCase();
let election = elections.some(({ id }) => id === requestedElection) ? requestedElection : elections[0].id;
const estimator = new Worker(asset('estimate-worker.js'));
let number, percent, decimal;
const empty = { type: 'FeatureCollection', features: [] };
const fallbackStyle = {
  version: 8,
  sources: { land: { type: 'geojson', data: asset('map-context.geojson').href } },
  layers: [
    { id: 'water', type: 'background', paint: { 'background-color': '#090909' } },
    { id: 'land', type: 'fill', source: 'land', paint: { 'fill-color': '#1d1d1d' } },
  ],
};
let contextGeometry = null;
const originalLabelFilters = new Map();

let result = null;
let visibleWalk = null;
let walkAreaKm2 = null;
let expanded = false;
let activeParty = null;
let selected = [34.7748, 32.0776];
let statusKey = 'calculating';
let hasError = false;
let requestId = 0;
let scheduled;
let estimateController;
let pointController;
let pinId = 0;
let pointGrid;
let isInitial;
let minutes = Number($('walk-minutes').value);
let fitPending = false;
let estimates = new Map();

maplibregl.setRTLTextPlugin(asset('map-rtl.js').href, true).catch(console.warn);
const map = new maplibregl.Map({
  container: 'map', style: fallbackStyle, center: selected, zoom: 13.7,
  minZoom: 6.5, maxZoom: 18, maxBounds: [[33.8, 29.2], [36.3, 33.7]],
  dragRotate: false, pitchWithRotate: false, maxPitch: 0,
  attributionControl: false,
});
map.touchZoomRotate.disableRotation();
map.doubleClickZoom.disable();
map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-right');
observeHeaderHeight(document.querySelector('[data-map-header]'), { onResize: () => map.resize() });

const markerElement = document.createElement('div');
const pin = document.createElement('div');
pin.className = 'pin';
markerElement.append(pin);
const marker = new maplibregl.Marker({ element: markerElement, anchor: 'bottom' }).setLngLat(selected).addTo(map);

function illuminatedColor(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return '#aaaaaa';
  const rgb = hex.slice(1).match(/../g).map((channel) => parseInt(channel, 16));
  const light = 0.15 + 0.31 * (1 - Math.max(...rgb) / 255);
  return '#' + rgb.map((channel) => Math.round(channel + (255 - channel) * light).toString(16).padStart(2, '0')).join('');
}

function highlightParty(party) {
  activeParty = party;
  for (const button of $('votes').querySelectorAll('.party-toggle')) {
    button.setAttribute('aria-pressed', String(button.dataset.party === activeParty));
  }
  if (!map.getLayer('vote-points')) return;
  const opacity = (all, match, rest) => activeParty === null
    ? all
    : ['case', ['==', ['get', 'party'], activeParty], match, rest];
  map.setPaintProperty('vote-points', 'circle-opacity', opacity(0.88, 1, 0.09));
  map.setPaintProperty('vote-halo', 'circle-opacity', opacity(0.16, 0.4, 0.015));
}

function paintMap() {
  if (!map.getSource('walk')) return;
  map.getSource('walk').setData(visibleWalk ?? empty);
  map.getSource('overlaps').setData(result?.overlaps ?? empty);
  map.getSource('vote-dots').setData(result?.dots ?? empty);
  const density = result?.areaKm2 ? result.votes / result.areaKm2 : 0;
  const scale = density > 8500 ? Math.sqrt(8500 / density) : 1;
  const radius = (halo) => [
    'interpolate', ['linear'], ['zoom'],
    ...[[9, 1.1], [13, 1.68], [15, 2.25], [18, 3.4]].flatMap(([zoom, pixels]) => [
      zoom, Math.max(1.05, pixels * scale) * halo,
    ]),
  ];
  const colors = result?.parties.flatMap((party) => [party.id, illuminatedColor(party.color)]) ?? [];
  const palette = colors.length ? ['match', ['get', 'party'], ...colors, '#aaaaaa'] : '#aaaaaa';
  for (const [layer, halo] of [['vote-points', 1], ['vote-halo', 2.3]]) {
    map.setPaintProperty(layer, 'circle-radius', radius(halo));
    map.setPaintProperty(layer, 'circle-color', palette);
  }
  highlightParty(activeParty);
}

function updateMapLanguage() {
  map.getCanvas().setAttribute('aria-label', t('canvas'));
  for (const [selector, key] of [['.maplibregl-ctrl-zoom-in', 'zoomIn'], ['.maplibregl-ctrl-zoom-out', 'zoomOut']]) {
    const button = map.getContainer().querySelector(selector);
    button?.setAttribute('aria-label', t(key));
    button?.setAttribute('title', t(key));
  }
  for (const layer of map.getStyle()?.layers ?? []) {
    if (!originalLabelFilters.has(layer.id)) originalLabelFilters.set(layer.id, layer.filter ?? null);
    const presentation = basemapLabelPresentation(layer, language, contextGeometry, originalLabelFilters.get(layer.id));
    if (!presentation) continue;
    map.setLayoutProperty(layer.id, 'text-field', presentation.textField);
    map.setFilter(layer.id, presentation.filter);
  }
}

map.on('style.load', () => {
  originalLabelFilters.clear();
  addOutsideMask(map, asset('basemap-outside-mask.geojson').href);
  map.addSource('walk', { type: 'geojson', data: empty });
  map.addSource('overlaps', { type: 'geojson', data: empty });
  map.addSource('vote-dots', { type: 'geojson', data: empty });
  map.addLayer({
    id: 'walk-fill', source: 'walk', type: 'fill',
    paint: { 'fill-color': '#bdbdbd', 'fill-opacity': 0.10 },
  });
  map.addLayer({
    id: 'area-lines', source: 'overlaps', type: 'line',
    paint: {
      'line-color': ['match', ['get', 'kind'], 'fallback', '#b8b8b8', '#8c8c8c'],
      'line-opacity': 0.66, 'line-width': 1.1, 'line-dasharray': [2, 2.4],
    },
  });
  map.addLayer({
    id: 'vote-halo', source: 'vote-dots', type: 'circle',
    paint: {
      'circle-color': '#aaaaaa', 'circle-radius': 3, 'circle-blur': 0.88,
      'circle-opacity': 0.16, 'circle-opacity-transition': { duration: 120 },
    },
  }, 'area-lines');
  map.addLayer({
    id: 'vote-points', source: 'vote-dots', type: 'circle',
    paint: {
      'circle-color': '#aaaaaa', 'circle-radius': 1.5,
      'circle-opacity': 0.88, 'circle-opacity-transition': { duration: 120 },
    },
  }, 'area-lines');
  map.addLayer({
    id: 'walk-glow', source: 'walk', type: 'line',
    layout: { 'line-join': 'round' },
    paint: { 'line-color': '#e0e0e0', 'line-width': 9, 'line-opacity': 0.2, 'line-blur': 4 },
  });
  map.addLayer({
    id: 'walk-line', source: 'walk', type: 'line',
    layout: { 'line-join': 'round' },
    paint: { 'line-color': '#eeeeee', 'line-width': 2.2 },
  });
  updateMapLanguage();
  paintMap();
});

fetch(asset('map-context.geojson'))
  .then(response => { if (!response.ok) throw new Error('Map context unavailable'); return response.json(); })
  .then(payload => { contextGeometry = mapContextGeometry(payload); updateMapLanguage(); })
  .catch(() => { /* The outside mask and dark fallback remain available. */ });

fetch('https://tiles.openfreemap.org/styles/dark', { signal: AbortSignal.timeout(6500) })
  .then((response) => {
    if (!response.ok) throw new Error('Street map unavailable');
    return response.json();
  })
  .then((style) => {
    map.setStyle(neutralBasemap(style), { diff: false });
  })
  .catch(() => { /* Keep the local land outline if the street style cannot load. */ });

function status(key, error = false) {
  statusKey = key;
  hasError = error;
  $('status').textContent = key ? t(key) : '';
  $('status').toggleAttribute('data-error', hasError);
  $('retry').hidden = !hasError;
}

function renderElectionOptions() {
  const select = $('election');
  select.dir = language === 'he' ? 'rtl' : 'ltr';
  select.replaceChildren(...elections.map(({ id, label }) => {
    const fullLabel = label[language];
    const optionLabel = compactElections.matches
      ? fullLabel.replace(/^.*? · /, (language === 'he' ? id.slice(1) : id) + ' · ')
      : fullLabel;
    return new Option(optionLabel, id);
  }));
  select.value = election;
  select.disabled = false;
}

function applyLanguage() {
  document.documentElement.lang = language;
  $('vote-section').dir = language === 'he' ? 'rtl' : 'ltr';
  document.title = t('title');
  const locale = language === 'he' ? 'he-IL' : 'en-US';
  number = new Intl.NumberFormat(locale);
  percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 });
  decimal = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  for (const node of document.querySelectorAll('[data-text]')) node.textContent = t(node.dataset.text);
  for (const node of document.querySelectorAll('[data-label]')) node.setAttribute('aria-label', t(node.dataset.label));
  for (const link of document.querySelectorAll('.header-link')) link.title = t(link.dataset.label);
  $('center').title = t('center');
  const other = language === 'he' ? 'en' : 'he';
  $('language-label').lang = other;
  $('language-label').dir = other === 'he' ? 'rtl' : 'ltr';
  $('language-label').textContent = other === 'he' ? 'עברית' : 'English';
  $('language').setAttribute('aria-label', other === 'he' ? 'Switch to Hebrew' : 'מעבר לאנגלית');
  $('language').title = $('language').getAttribute('aria-label');
  renderElectionOptions();
  status(statusKey, hasError);
  renderWalkTime();
  updateMapLanguage();
  renderResults();
}

function renderWalkTime() {
  for (const node of document.querySelectorAll('[data-walk-title]')) node.textContent = t('walkTitle')(minutes);
  $('walk-minutes').setAttribute('aria-valuetext', t('minutes')(minutes));
  $('contour-key').hidden = minutes === 0;
}

function votes() {
  const positive = result?.parties.filter((party) => party.votes > 0) ?? [];
  $('votes').replaceChildren(...(expanded && result ? result.parties : positive.slice(0, 8)).map((party) => {
    const row = document.createElement('li');
    row.className = 'vote-row';
    row.style.setProperty('--party', illuminatedColor(party.color));
    row.style.setProperty('--share', (party.share * 100) + '%');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'party-toggle';
    button.dataset.party = party.id;
    button.disabled = party.votes === 0;
    button.setAttribute('aria-pressed', String(party.id === activeParty));
    const label = document.createElement('span');
    label.className = 'vote-label';
    const fields = [
      ['swatch', ''], ['party-name', language === 'he' ? party.nameHe || party.name : party.name || party.nameHe],
      ['count', number.format(party.votes)], ['share', percent.format(party.share)],
    ];
    for (const [className, value] of fields) {
      const cell = document.createElement('span');
      cell.className = className;
      if (className === 'party-name') cell.dir = 'auto';
      cell.textContent = value;
      label.append(cell);
    }
    const track = document.createElement('span');
    track.className = 'track';
    track.setAttribute('aria-hidden', 'true');
    track.append(document.createElement('i'));
    button.append(label, track);
    row.append(button);
    return row;
  }));
  $('more').hidden = !positive.length || result.parties.length <= Math.min(8, positive.length);
  $('more').textContent = expanded ? t('fewer') : t('showAll')(number.format(result?.parties.length ?? 0));
  $('more').setAttribute('aria-expanded', String(expanded));
}

function renderResults() {
  $('vote-total').textContent = result ? number.format(result.votes) : '—';
  $('walk-size').replaceChildren(document.createTextNode(walkAreaKm2 === null ? '—' : decimal.format(walkAreaKm2)));
  if (walkAreaKm2 !== null) {
    const unit = document.createElement('small');
    unit.textContent = ' ' + t('unit');
    $('walk-size').append(unit);
  }
  $('vote-section').hidden = !result?.votes;
  $('dot-key').hidden = !result?.dots?.features.length;
  votes();
}

function fitWalk(walk, duration = 500) {
  const bounds = new maplibregl.LngLatBounds(selected, selected);
  const extend = (part) => {
    if (typeof part[0] === 'number') bounds.extend(part);
    else part.forEach(extend);
  };
  extend(walk.geometry.coordinates);
  const mobile = mobileLayout.matches;
  const pad = mobile ? { top: 68, bottom: 69, left: 28, right: 30 } : { top: 86, bottom: 86, left: 70, right: 70 };
  map.fitBounds(bounds, { padding: pad, maxZoom: 15.1, duration });
}

function estimateWalk(id, minutes, electionId, signal) {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      estimator.removeEventListener('message', receive);
      estimator.removeEventListener('error', fail);
      signal.removeEventListener('abort', fail);
    };
    const fail = () => {
      cleanup();
      reject(new Error('Estimate unavailable'));
    };
    const receive = ({ data }) => {
      if (data.id !== id) return;
      if (data.walk) {
        visibleWalk = data.walk;
        paintMap();
        return;
      }
      cleanup();
      if (data.error) reject(new Error(data.error));
      else resolve(data.result);
    };
    estimator.addEventListener('message', receive);
    estimator.addEventListener('error', fail);
    signal.addEventListener('abort', fail, { once: true });
    estimator.postMessage({ id, pin: pinId, minutes, election: electionId });
  });
}

async function loadRoute(path, point, signal) {
  const response = await fetch(asset(path), point ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(point), signal,
  } : { signal });
  if (!response.ok) {
    throw new Error({ 400: 'outside', 422: 'noRoute', 503: 'busy' }[response.status] || 'failed');
  }
  return response.arrayBuffer();
}

function gridForPoint() {
  if (!pointGrid) {
    const pin = pinId;
    const start = [...selected];
    pointGrid = loadRoute(
      isInitial ? 'initial-grid.tiff' : 'api/isochrone',
      isInitial ? null : { lon: start[0], lat: start[1] },
      pointController.signal,
    ).then((grid) => {
      if (pin === pinId) estimator.postMessage({ pin, grid, start }, [grid]);
    }).catch((error) => {
      if (pin === pinId) pointGrid = undefined;
      throw error;
    });
  }
  return pointGrid;
}

function showEstimate(estimate) {
  result = estimate;
  visibleWalk = estimate.walk;
  walkAreaKm2 = estimate.areaKm2;
  status(estimate.votes || minutes === 0 ? '' : 'noVotes');
  renderResults();
  paintMap();
  fitIfRequested();
}

function fitIfRequested() {
  if (fitPending && visibleWalk && result) {
    fitPending = false;
    fitWalk(visibleWalk);
  }
}

function updateWalk({ electionOnly = false } = {}) {
  const id = ++requestId;
  const duration = minutes;
  const electionId = election;
  const cacheKey = electionId + ':' + duration;
  clearTimeout(scheduled);
  estimateController?.abort();
  renderWalkTime();
  if (duration === 0) {
    fitPending = false;
    showEstimate({ votes: 0, areaKm2: 0, parties: [], walk: null });
    return;
  }
  if (estimates.has(cacheKey)) {
    showEstimate(estimates.get(cacheKey));
    return;
  }
  status(electionOnly && visibleWalk ? 'loadingElection' : 'calculating');
  result = null;
  if (!electionOnly) {
    visibleWalk = null;
    walkAreaKm2 = null;
  }
  renderResults();
  paintMap();

  estimateController = new AbortController();
  const { signal } = estimateController;
  scheduled = setTimeout(async () => {
    try {
      await gridForPoint();
      if (id !== requestId) return;
      const estimate = await estimateWalk(id, duration, electionId, signal);
      if (id !== requestId) return;
      if (estimates.size >= 5) estimates.delete(estimates.keys().next().value);
      estimates.set(cacheKey, estimate);
      showEstimate(estimate);
    } catch (error) {
      if (id !== requestId) return;
      if (error.message !== 'electionUnavailable') {
        visibleWalk = null;
        walkAreaKm2 = null;
        renderResults();
        paintMap();
      }
      status(['outside', 'noRoute', 'busy', 'electionUnavailable'].includes(error.message) ? error.message : 'failed', true);
    }
  }, 45);
}

function selectPoint(point, initial = false) {
  selected = point;
  pointController?.abort();
  pointController = new AbortController();
  pinId++;
  isInitial = initial;
  pointGrid = undefined;
  estimates = new Map();
  marker.setLngLat(point);
  $('coordinates').textContent = point[1].toFixed(5) + ', ' + point[0].toFixed(5);
  expanded = false;
  activeParty = null;
  fitPending = true;
  updateWalk();
}

map.on('click', (event) => selectPoint(event.lngLat.toArray()));
map.on('resize', () => { if (result?.walk) fitWalk(result.walk, 0); });
$('walk-minutes').addEventListener('input', (event) => {
  minutes = Number(event.target.value);
  updateWalk();
});
$('walk-minutes').addEventListener('change', () => {
  fitPending = minutes > 0;
  fitIfRequested();
});
$('center').addEventListener('click', () => selectPoint(map.getCenter().toArray()));
compactElections.addEventListener('change', renderElectionOptions);
$('election').addEventListener('change', (event) => {
  election = event.target.value;
  const url = new URL(location.href);
  url.searchParams.set('election', election);
  history.replaceState(history.state, '', url);
  expanded = false;
  activeParty = null;
  updateWalk({ electionOnly: true });
});
$('language').addEventListener('click', () => {
  language = language === 'he' ? 'en' : 'he';
  history.replaceState(history.state, '', languageUrl(location.href, language));
  applyLanguage();
});
$('retry').addEventListener('click', () => {
  if (statusKey === 'electionUnavailable') updateWalk({ electionOnly: true });
  else selectPoint(selected, isInitial);
});
$('votes').addEventListener('click', (event) => {
  const button = event.target.closest('.party-toggle');
  if (button) highlightParty(activeParty === button.dataset.party ? null : button.dataset.party);
});
$('more').addEventListener('click', () => {
  expanded = !expanded;
  if (!expanded && !result.parties.slice(0, 8).some((party) => party.id === activeParty)) highlightParty(null);
  votes();
});
applyLanguage();
selectPoint(selected, true);
