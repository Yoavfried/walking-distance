# Walking Distance / מרחק הליכה

[Open Walking Distance](https://yoavfried.com/walking-distance) · [Report an issue](https://github.com/Yoavfried/walking-distance/issues)

Drop a pin in Israel and set a walking time from 0 to 30 minutes. The map shows
the estimated area reachable on foot and how results break down within it
for any Knesset election from K17 (2006) through K26 (2026). It is available in
Hebrew and English.

A clean URL opens in English, regardless of browser language or an older saved
preference. Add `?lang=he` for Hebrew or `?lang=en` for English. The language
button writes this choice to the URL and preserves the current election,
walking time, pin, results, other query parameters and URL fragment.

The neutral black header follows the same two-row contract as the Election Map
and Knesset Map: project title on the left, then Home, Source and Language
controls on the right. Desktop uses a single header row and an edge-to-edge
results sidebar on the right: 400 pixels wide, or 360 pixels at 1000–1199px.
The election selector sits at the top of that sidebar. Below 1000px, the map
sits above the results and walking-time slider, and the selector moves back
into the header's second row without resetting the election or current walk.
`map-header.css`, `map-header-manrope.ttf` and `map-header-font-OFL.txt` are
identical local copies of the shared portfolio header assets. Update the copies
together when changing the shared design. Party colors retain their data meaning.

`map-ui.css` shares the map-body typography and credits contract with the other
two maps: local Manrope 400/600, local Heebo for Hebrew, 14px body text, 12px
labels and 22px section headings. Its local font files and SIL licenses ship in
both build modes. A single strip at the bottom of the map links OpenFreeMap,
OpenMapTiles and OpenStreetMap; it replaces the duplicate automatic and sidebar
attributions. Keep the shared CSS and font copies synchronized with Portfolio.

The exact Election Map display footprint and outside-mask files are included as
`map-context.geojson` and `basemap-outside-mask.geojson`. The mask is placed
above base-map layers and below walking/election overlays; base labels keep
their original filters plus the same footprint and label exclusions used in
the Election Map. These assets only control map presentation. They do not clip,
replace or recalculate the walking grid, election polygons, vote counts or pin.

The local `favicon.svg`, `favicon.ico` and `apple-touch-icon.png` are identical
copies of the portfolio's `yf.` brand icons. Both production and demo builds
serve them from this app's own base path; keep the copies in sync with the
canonical portfolio assets when updating the shared brand.

The source HTML includes English Open Graph and Twitter sharing metadata for
Walking Distance. The `1200×630` PNG preview is served by the portfolio at
[`/social/walking-distance-v20261217b.png`](https://yoavfried.com/social/walking-distance-v20261217b.png).
The hosting build preserves one canonical link and applies `PUBLIC_ORIGIN` and
`BASE_PATH` to its canonical, Open Graph and Twitter page URLs.

## How The Estimate Works

1. [Valhalla](https://valhalla.github.io/valhalla/api/isochrone/api-reference/)
   returns one 30-minute pedestrian travel-time grid per pin. The browser turns
   that grid into a boundary for each selected minute; moving the slider does
   not send another routing request. Switching elections reuses the same pin,
   walking time, and grid. The initial pin uses a bundled grid.
2. The [Israeli Election Map](https://github.com/Yoavfried/Israel-Elections-Map)
   supplies the results and geography for each election. We use the visible statistical-area and grouped
   result polygons, or whole-locality polygons where the election map does not
   have a split. We don't count a group and its components twice. Marker-only
   results, unassigned ballots and double envelopes are excluded.
3. For each party, we count the fraction of its votes proportional to the
   fraction of each result polygon covered by the walk, measured in EPSG:6933.
   For example, 10% of a polygon with 600 valid votes contributes about 60 votes.
   We assume the votes are spread evenly across the polygon. If a result polygon
   is entirely inside the walk's outer boundary and partly reachable, interior
   holes do not reduce its count. A polygon entirely inside a hole contributes
   nothing. Largest-remainder rounding keeps the party counts whole and their
   sum equal to the rounded total.
4. Each dot is one estimated vote, placed within the reachable part of a
   contributing polygon. The dots do not show where individual voters live.

## Limits

- The walking boundary is an estimate, not street-by-street directions. In the
  grids tested, cells were about 100 meters across; two streets on opposite
  sides of a barrier can share one cell even when their walking times differ.
  A small diamond-shaped hole can be a grid artifact, not a real obstacle.
- The browser corrects the known [north-shifted Valhalla GeoTIFF origin](https://github.com/valhalla/valhalla/blob/3.9.1/src/tyr/isochrone_serializer.cc#L316-L328)
  when the zero-minute cell confirms the shift. It interpolates between known
  times but does not assign a time to cells with missing data.
- Election polygons can cover more than one statistical area, and some results
  are not mapped. The tool cannot recover exact results for arbitrary streets
  or tell where any individual voted. Coverage and boundaries vary by election.
  The walking network represents current routes, not historical ones.

## Sources And Privacy

Street tiles are provided by [OpenFreeMap](https://openfreemap.org/) from
[OpenStreetMap](https://www.openstreetmap.org/copyright). Valhalla also uses
OpenStreetMap for pedestrian routing.

The app is ad-free. It doesn't store selected pins; new pin coordinates are
sent to the site's routing endpoint and its routing provider to calculate the
walk. The app does not write pins, election choices or language preferences to
browser storage; the selected language and election are reflected in the URL.
The browser also loads map tiles from OpenFreeMap. Manrope and Heebo fonts are
served locally; the page makes no Google Fonts request.

## Data Downloads

- [Walking Distance's K26 snapshot (JSON)](https://yoavfried.com/walking-distance/k26-results.json)
  contains party labels and aggregate vote counts for the areas used here. Its
  `units` array has area IDs, polygon coordinates, area and bounds in EPSG:6933,
  party vote counts, and a type indicating direct, grouped or fallback results.
  `buildId` identifies the upstream election-map build. This is derived data,
  not per-ballot-box results, and it does not contain voter locations.
  Other snapshots follow the same path pattern, from `k17-results.json` to
  `k26-results.json`. The browser loads only the selected election's snapshot.
- [Israeli Election Map data downloads](https://github.com/Yoavfried/Israel-Elections-Map/tree/main/data)
  has the underlying ballot tables, geography packages and source notes.
  They are maintained in that separate project rather than duplicated here.

## Run Locally

For a quick preview, use Node.js 22+:

```sh
git clone https://github.com/Yoavfried/walking-distance.git
cd walking-distance
cd hosting
npm ci
npm run demo
```

Open [the local demo](http://127.0.0.1:4187/walking-distance/). It downloads the
published snapshots and starting grid, verifies the digests of its downloaded
map-library code, and builds the app from your checkout. You can use the map,
results, and minute slider at the starting pin without Python, a cloud account,
or any secrets. To enable new pins, run your own
[Valhalla server](https://valhalla.github.io/valhalla/) with GeoTIFF support and
set `WALK_VOTE_LOCAL_VALHALLA_URL` to its loopback `/isochrone` URL, for example
`http://127.0.0.1:8002/isochrone`, before running the demo. It never uses the
live site's private routing service.

## Rebuild The Data And Run Tests

The full source-data build needs Python 3.12+, a checkout of
[Israeli Election Map](https://github.com/Yoavfried/Israel-Elections-Map) with
generated data under `web/app/public/data/v2/`, and that checkout's web
dependencies installed. Follow its build instructions, then set
`WALK_VOTE_REPO` to the election-map checkout's root. If needed, set
`WALK_VOTE_PYTHON` to the Python executable to use for export.

From the Walking Distance repository root:
```sh
python -m pip install --target .deps shapely==2.2.0 pyproj==3.8.0
python -m unittest test_estimation
cd hosting
npm ci
npm test
npm run prepare:start
npm run build
```

`npm test` can also run on its own without Python or the election-map checkout.
`prepare:start` fetches the initial walking grid; `npm run build` writes the
browser assets and a snapshot for each election to `hosting/dist-public/`.
To preview locally generated snapshots, run `node build.mjs --demo --local-data`
and then `node demo-server.mjs` from `hosting/`.

For a UI-only release that keeps the already published election snapshots and
starting grid, run `npm run build -- --published-data` from `hosting/`. This
uses the same bounded downloads and pinned map-library digests as the demo,
but writes deployable assets to `hosting/dist-public/`. It does not regenerate
the election data, query a new pin, change the Worker configuration, or read
deployment secrets. Review and test this output before publishing it through
the existing Worker. Keep the Worker's configured variables and secrets, the
rate limits, and the protected routing service unchanged.

## How The Site Is Hosted

- `app.js` renders the map and results. `hosting/contour.mjs` and
  `hosting/estimate.mjs` turn a walking grid into a boundary and vote estimate
  inside a browser worker. `hosting/export-data.py` generates the snapshot.
- `hosting/worker.mjs` is the Cloudflare entry point for static assets and
  rate-limited routing requests. `hosting/router/` contains the protected
  Vercel service that builds and runs the site's regional Valhalla pedestrian graph.
  It takes a coordinate pair and returns a 30-minute grid; it receives no
  election results or account data.
- For a hosted copy, protect all URLs on **your own** Vercel routing project.
  Set `WALKING_ROUTER_URL` on **your own** Worker and put its Vercel automation
  bypass key in the Worker secret `WALKING_ROUTER_BYPASS`. Never put it in the
  browser or in Git. Hosted routing does not fall back to the shared public API
  when the private route fails.

The build can use the shared [public Valhalla service](https://valhalla.openstreetmap.de/)
for the bundled starting grid. Read its [usage guidance](https://github.com/valhalla/valhalla#public-servers)
before using it. For a hosted build, request the default pin (34.7748, 32.0776)
from your own protected router and pass its TIFF to
`npm run prepare:start -- path/to/initial-grid.tiff` instead.
Generated assets, the routing graph, caches, and deployment credentials are not
committed.

## License

The original Walking Distance code and documentation in this repository are
available under the [MIT License](LICENSE). You can inspect, modify, or deploy
your own copy without changing the hosted site. The license does not grant
access to the production infrastructure or its protected routing service.
Election data, map data, and third-party components retain their own terms.
