# LogPulse — Incident Analysis and Field Handover

LogPulse remains a web-server log analyser for Nginx/Apache access logs. The Lab 4 extension adds locally stored, geotagged incident handover notes to that same operations domain. Operators can capture where an incident was observed, save notes while offline, group nearby reports, and inspect them on a Canvas scatter map.

## Run locally

Install the dependencies, build the existing Tailwind stylesheet, and start the Vite development server (required for Geolocation and Service Workers):

```powershell
npm.cmd install
npm.cmd run build:css
npm.cmd run dev
```

Open the localhost URL printed by Vite (typically `http://localhost:5173`) in Chrome or Edge. Do not open `index.html` using `file://`. There is no backend; log reports and field notes remain in browser storage.

## Register-number rules (R = 102)

The register number is the last three digits supplied for this submission. The calculations below determine the field-note worker, map, test data, database, cache, and draft interval.

| Rule | Calculation | Implementation |
|---|---|---|
| P1 — worker analysis | `102 mod 3 = 0`; `D = 50 + 102 = 152 m` | Connected proximity clusters use Haversine distance and a 152 m default radius. The radius is a saved setting and is passed to the worker. |
| P2 — Canvas visual | `102 mod 4 = 2` | Interactive scatter map of incident latitude/longitude, coloured by P1 cluster; impact alerts are outlined. |
| P3 — test data | `5,000 + 100 × (102 mod 50) = 5,200` | Generate Test Data writes 5,200 synthetic incident notes in one IndexedDB transaction around a captured or manually entered origin. |
| P4 — IndexedDB | `102` is even | Database `logpulse_102`, version 2; `by_category` is the required index and `by_timestamp` supports date filtering and newest-first retrieval. The v2 upgrade adds `by_category`. |
| P5 — app-shell cache | `logpulse-102-v1` → `logpulse-102-v2` | The assignment cache target was v2; the current service worker uses v14 to refresh assets and bypass stale HTTP-cache responses during precaching, and removes older `logpulse-102-*` caches on activation. |
| P6 — draft interval | `2 + (102 mod 4) = 4 seconds` | The incident form saves to Session Storage on every input and every four seconds. |

## API chain and storage choices

The field-note workflow connects the browser APIs rather than presenting separate API demos:

1. Geolocation fills the incident's latitude, longitude, and accuracy. Permission denial, unavailable position, or timeout leaves manual coordinates and a location-pending save available.
2. The partially completed form and list filter are stored in Session Storage for the current tab; the tab visit counter is also session-scoped.
3. Saving creates or updates an incident object in IndexedDB `logpulse_102`. The Web Worker reads the records retrieved through the timestamp index and performs P1 clustering.
4. The worker's clustered records feed the Canvas scatter map. Local Storage settings change the worker's radius and alert threshold and the Canvas palette.
5. The Service Worker caches the page and its local dependencies so notes, storage, analysis, and the map remain available offline.

Uploading an access log or loading the sample log fills a new incident draft with its source, busiest endpoint, inferred category, request/error counts, and available latency metrics. Impact duration and location remain for the operator to enter because the log does not establish either value. An existing record being edited is left untouched.

Worker and main-thread incident analyses update the endpoint report with note counts, average impact, and alert rates grouped by incident category. Selecting a record highlights its map point, displays its proximity/alert result, and marks its category in that report. A selected record also switches the status distribution, error summary, deep-analysis cards, and top-client list to the access-log snapshot saved with that record. For handovers without a saved log snapshot, the panels show traffic/client details as unavailable and display the record's category, impact, location, and proximity instead of leaving the previous upload visible.

```text
Geolocation / manual fallback → Session draft → IndexedDB incident record
                                     ↓ timestamp cursor
Local Storage settings → Web Worker (P1 clusters) → Canvas scatter map (P2)
Service Worker + Cache Storage wrap the app shell and keep this flow available offline.
```

The page restores a tab draft during startup before requesting any location. Geolocation is only requested after the operator presses **Capture location**, so a fresh fix overwrites stale draft coordinates rather than being replaced by them. Requests use high accuracy, a 12-second timeout, and a 60-second maximum age: incident location benefits from an accurate fix, while a bounded wait avoids holding up field entry.

| Data | Browser storage | Reason |
|---|---|---|
| Radius, default incident category, map palette, impact-alert threshold | Local Storage, one JSON key: `logpulse-field-settings` | These are persistent operator preferences and directly change analysis, form defaults, or drawing. |
| Existing dark-mode and reduced-motion preferences | Local Storage (`logpulse-theme`, `logpulse-motion`) | Preserves the existing LogPulse accessibility controls. |
| Draft incident form, current incident filter, and visits in this tab | Session Storage | Work-in-progress and tab activity should survive refresh but not be shared with a new tab. |
| Incident notes | IndexedDB `logpulse_102`, version 2, `incidents` object store | Structured records support create, retrieve, update, delete, date/category indexes, and offline use. |
| Existing parsed log analyses | IndexedDB `logpulse-db`, `analyses` store | Keeps the original log-analyser report history and its behavior intact. |
| App shell and local assets | Cache Storage, `logpulse-102-v14` | The Service Worker provides offline navigation and versioned cache cleanup. |

Each incident object contains an auto-generated `id`, `timestamp`, `latitude`, `longitude`, `accuracy`, a numeric `impactMinutes`, a categorical incident type, title, notes, and `updatedAt`. Log-prefilled records also retain a compact `trafficSnapshot` (status counts/codes, top endpoints and clients, and aggregate traffic metrics) so selection can restore the matching dashboard view. A note with no coordinates is saved with null location fields rather than being blocked.

## Implementation notes

- **Existing LogPulse dashboard:** the original access-log upload, chunked parsing, report persistence, deep analysis, display preferences, clipboard handover, and CSS remain in place.
- **JavaScript concepts:** both workflows use objects and arrays; the existing log worker uses `Map` and `Set` for aggregation, while incident analysis uses a spatial `Map`, a `Set` for unique clusters, and union-find for connected groups.
- **IndexedDB:** `incident.js` wraps open, cursor, create/update/delete, date-range/category lookups, and one-transaction test-data insertion in Promises. The v2 upgrade creates the category index while retaining the timestamp index.
- **Web Worker:** the main page reads incident objects through the timestamp index and sends that snapshot with `postMessage`; the worker does not open the database. This keeps IndexedDB CRUD and filtering in one place while moving the expensive clustering loop off the UI thread. `worker.js` imports the shared `analysis.js` and reports progress; Cancel terminates it. The main-thread comparison uses the same algorithm and `performance.now()`.
- **Canvas:** the scatter map is drawn directly with the Canvas 2D context; it handles `devicePixelRatio`, axes, cluster/alert/pending legends, point hit-testing, a hover tooltip, click-to-inspect, and PNG export.
- **Incident selection:** the IndexedDB-backed records view shows ten selectable notes per page, can be collapsed, and synchronizes a selected record with the Canvas, endpoint/category report, status distribution, error summary, deep-analysis cards, and top-client list. Traffic fields come from the record's saved snapshot; absent evidence is labeled unavailable rather than inferred.
- **Input and failures:** coordinates are range-checked and must be supplied as a pair. The form supports pending location, IndexedDB and storage failures are reported, and date filters use `IDBKeyRange` on the timestamp index.
- **Offline shell:** `service-worker.js` precaches the application files and local media, answers requests from Cache Storage, and deletes older LogPulse R=102 cache versions during activation.

The main-thread analysis is deliberately offered as a separate comparison control; it can freeze interaction while running. The worker path is the normal analysis path. The synthetic dataset is generated locally and does not upload incident or location data.

## Test checklist

- Build CSS and open the application over `http://localhost:5500`.
- Change the field settings, save, reload, and confirm the single JSON setting key and updated worker/map behavior.
- Type an incomplete incident, refresh the same tab, and confirm the draft restores; open a new tab and confirm it has no draft and its own visit count.
- Capture a location, then test permission denial, position unavailable, and timeout. Confirm manual coordinates and location-pending saves remain available.
- Create, edit, filter by category/date, and delete incident notes. In DevTools → Application → IndexedDB, inspect `logpulse_102` v2 and its `by_category` / `by_timestamp` indexes.
- Upload a log and load the sample log; check that each fills a reviewable incident draft without fabricating impact duration or location.
- Capture or enter coordinates and generate exactly 5,200 records. Confirm the transaction duration, worker progress, Cancel control, cluster totals, and Canvas map.
- Run the analysis in the worker and on the main thread; confirm both update the endpoint report with category summaries.
- Confirm incident records are paginated ten at a time, collapse/expand works, and selecting a record updates the map, category report, status distribution, HTTP error codes, deep-analysis cards, and top clients. Check both a log-backed record and a manual record without a traffic snapshot.
- Hover/click a map point, change the palette/radius/alert threshold, and export the Canvas as PNG.
- Inspect Local Storage, Session Storage, Service Worker status, and Cache Storage in DevTools. Switch Network to Offline, reload, and add/analyse an incident note.
- Test the original upload/sample log, IndexedDB report restore, filters, accessibility preferences, and clipboard handover to ensure the LogPulse dashboard remains usable.

### Validation snapshot

- JavaScript syntax checks, the targeted proximity-clustering assertion, and `npm.cmd run build:css` passed.
- In the browser, the existing sample log produced 4 valid requests and 1 malformed line. Incident create/edit/delete and category/date-index filtering worked.
- The R=102 generator stored 5,200 notes in one transaction; the worker reported 20 proximity groups. Saving a 300 m radius changed the same dataset to one connected group, confirming that the setting reaches analysis.
- Browser-tested sample-log and valid uploaded access-log draft autofill, both incident-analysis controls updating the category report, 10-record pagination, record-to-map/report selection, and collapse/expand.
- Selecting a log-backed incident restored its saved status counts/codes, endpoint metrics, and client list; selecting a manual incident cleared those values and showed its own category, impact, proximity, and location. Both worker and main-thread runs preserved the selected-record views.
- The Service Worker uses v14 to refresh the latest app assets. Install-time precaching bypasses stale HTTP-cache responses. Edge CDP validation confirmed an offline reload and a new incident saved to IndexedDB while `navigator.onLine` was false. A visible DevTools Network-panel screenshot and the requested cache v1-to-v2 before/after screenshots were not captured; the validation was performed with v12.

## React components practice

The React components section demonstrates a heading, a profile card, and an interactive counter.
- A prop is a value passed from a parent component to configure a child component.
- List keys help React identify items consistently when a list changes.
- Calling `setCount` updates state and React re-renders the counter with the new value.

The submission PDF includes genuine application screenshots and labels which DevTools-panel captures remain missing. The captured Console event stream was empty, so the reflection distinguishes user-reported, application-status, and browser-network messages instead of presenting them as Console errors.

## Media and accessibility

The existing incident-briefing SVGs, alert audio, captions, responsive layouts, theme and reduced-motion controls, focus styling, and print rules are retained. The field-note panels follow the same responsive, keyboard-accessible dashboard styles.
