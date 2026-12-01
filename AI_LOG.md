# AI Activity Log

## 2026-11-05

### Prompt
> Use tailwind css with cli instead of using <script> tags. Also create an AI log file with a record of each prompt, and tasks undertaken by the agent.

### Tasks undertaken
- Inspected the existing static HTML page and README.
- Replaced the Tailwind CDN script/configuration with a compiled `dist/output.css` link.
- Added Tailwind CLI configuration and npm scripts.
- Added the Tailwind source stylesheet at `src/input.css`.
- Preserved the page's existing custom CSS selectors in the HTML document.
- Added this activity log for the prompt and implementation record.
- Ran `npm.cmd install` and `npm.cmd run build:css`; both completed successfully.
- Recorded the PowerShell `npm` execution-policy issue and used the Windows `npm.cmd` shim for validation.

## 2026-11-11

### Prompt
> Tell me where to get the media assets mentioned here, and generate everything according to the rubrics, criteria, examples and instructions given.

### Tasks undertaken
- Reviewed the student briefing, teacher note, lab question, existing dashboard, and project configuration.
- Added a context-aware incident handover section to the LogPulse web server log analyser.
- Added original local SVG illustrations, a generated alert audio cue, and speaker-aware WebVTT captions.
- Added CSS-only responsive art direction, touch and keyboard adaptations, dark mode, high contrast, reduced motion, print output, filtering, and form validation.
- Added the required context matrix, selector map, challenge descriptions, browser notes, and media credit guidance to `README.md`.
- Verified the page in Chrome at desktop and mobile widths.
- Confirmed no JavaScript, `<script>` tag, or inline event handler was added.
- Ran `npm.cmd run build:css` successfully.

### Media guidance
- The included `media/incident-wide.svg`, `media/incident-phone.svg`, and `media/incident-alert.wav` are original local assets created for this submission.
- If replacement assets are needed, suggested openly licensed sources were Unsplash, Pexels, Pixabay, and Wikimedia Commons. Any replacement should include creator, source URL, and licence details.

### Unsuitable suggestion identified
- A JavaScript-based upload/filter implementation was rejected because the assignment explicitly prohibits JavaScript.
- CSS-only radio-state filtering and native HTML form validation were retained instead because they satisfy the interaction requirements without breaking the hard constraint.

## 2026-11-11

### Prompt
> Remove the AI usage section from the readme and update AI_LOG.md instead accordingly

### Tasks undertaken

- Removed the AI usage section from `README.md`.
- Consolidated the implementation history, media guidance, validation, and rejected approach in this file.

## 2026-11-18

### Prompt
> Add the js components as per the md file

### Tasks undertaken
- Added `app.js` and connected it to the existing LogPulse dashboard.
- Implemented log-file and sample-data processing with validation and clear error states.
- Added Local Storage preferences, Session Storage filter state, IndexedDB report persistence, Geolocation permission handling and Web Worker analysis.
- Added endpoint reporting, status bars, export, location feedback and a 50,000-record worker stress test.
- Updated the README to document the JavaScript concepts and required Web APIs.
- Ran `node --check app.js` and `npm.cmd run build:css` successfully.

## 2026-11-18

### Prompt
> Rework the web worker for deeper analysis of the current data. Also add an API relevant to the work being done by the webpage

### Tasks undertaken
- Reworked the Web Worker parser for combined Nginx/Apache access-log format.
- Added hourly traffic, peak-error, client-IP, bot, byte, endpoint-status, and latency-bucket aggregation.
- Replaced unbounded latency-line retention with bounded bucket/count aggregation suitable for very large logs.
- Added deep-analysis and top-client dashboard panels.
- Added the Clipboard API for copying an operational incident summary.
- Added clipboard unavailable/permission-denied handling and documentation.

## 2026-11-18

### Prompt
> Update the AI log and the readme

### Tasks undertaken
- Documented the streaming file workflow and 3.3 GB access-log handling in `README.md`.
- Added the reset-filter behavior and its Session Storage interaction to the implementation documentation.
- Documented combined Nginx/Apache parsing, deep worker insights, Clipboard API behavior and browser error handling.
- Expanded the README test checklist for persistent preferences, tab session behavior, IndexedDB, geolocation, Web Worker responsiveness and clipboard permissions.
- Updated this AI log with the new implementation and documentation scope.

## 2026-11-25

### Prompt
> Use the ppts to build the web app asked for in the word doc. Take R=102. Uptate the ai log and readme files.

> Keep the previous domain. Implement all the deliverables on that framework only.

### Tasks undertaken
- Read the Lab 4 Word brief, the student guide slides, and the expected-output slides; calculated each R=102 parameter and documented it in `README.md`.
- Preserved the existing LogPulse web-server log analyser, layout, and styles. Added incident field-handover records as an extension of the same operations domain rather than replacing it with the slide deck's Campus Connect example.
- Added the `logpulse_102` IndexedDB v2 store and timestamp/category indexes, persistent JSON field-analysis settings, tab-only drafts and filters, geolocation with manual/pending fallbacks, and R=102's 5,200-record generator.
- Added a separate Web Worker using Haversine-based proximity clustering, progress and cancellation controls, a main-thread timing comparison, an interactive high-DPI Canvas scatter map, and PNG export.
- Added the LogPulse R=102 web app manifest, versioned offline cache and online/offline indicator; documented API storage decisions, data flow, test steps, and the evidence still to be captured manually.
- Fixed an existing escaped-regex error in the original inline log-analysis worker; verified the sample log again reports four valid requests and one malformed line.
- Browser-tested incident create/edit/delete, category/date filtering, settings affecting worker results, and the exact 5,200-record generation path. One run stored the generated records in a single transaction and produced 20 proximity groups.

### Validation
- `node --check` passed for the application, incident, shared-analysis, Web Worker, and Service Worker scripts.
- `npm.cmd run build:css` completed successfully.
- The browser confirmed the service worker was active with cache `logpulse-102-v2`; the offline-toggle automation stalled before returning a result, so the manual DevTools offline/reload check remains on the README checklist.
- A first draft briefly used a different example domain, but it was reverted before continuing; the delivered app and documentation remain on LogPulse.

## 2026-11-25

### Prompt
> When the user uploads a log or the sample log option is selected, autofill the fields in the incident field notes section. When test data is generated, and the user clicks on analyse in web worker or use main thread, make sure the analysis shows up dynamically in the top requested endpoints section. Also in the incident handover records section, make only 10 records visible at a time with nav options, and add a button to collapse the section entirely for easy scrolling. Make every record selectabl so that clicking on it highlights it in the map and the stored analysis shows up in the relevant visualisation sections including the endpoints section

### Tasks undertaken
- Connected uploaded and sample access-log analyses to the incident draft; inferred the category and copied request, error, endpoint, and latency details without inventing impact duration or location.
- Connected Web Worker and main-thread incident results to the existing endpoint report, with incident-category counts, average impact, alert rates, and selected-record emphasis.
- Added ten-record pagination, selectable record buttons, selected map-point highlighting and detail, plus a collapsible incident-record content area.
- Updated the README and bumped the app-shell cache to v9; install-time precaching bypasses stale HTTP-cache responses.

### Validation
- `node --check` passed for `app.js`, `incident.js`, and `service-worker.js`; `npm.cmd run build:css` and `git diff --check` passed.
- Browser checks confirmed sample-log and valid two-request file-upload draft autofill, 5,200 generated records, category summaries from both analysis controls, ten-record pages, selection synchronized to the map and endpoint report, and collapse/expand behavior.

## 2026-11-25

### Prompt
> The status distribution, error codes, deep traffic analysis and top clients sections do not update with the selected incident handover records, they stay stuck with whatever was last uploaded

### Tasks undertaken
- Connected record selection to the status-distribution, error-summary, deep-analysis, and top-client panels so those views no longer retain unrelated data from the most recently uploaded log.
- Saved a compact access-log traffic snapshot with log-prefilled incident records and restored it when a record is selected.
- Added exact HTTP error-code counts and explicit no-snapshot states that show the selected record's category, impact, proximity, and location without inventing traffic or client data.
- Retained a notes-based fallback for older log-prefilled records and bumped the Service Worker cache to v12.

### Validation
- `node --check` passed for `app.js`, `incident.js`, and `service-worker.js`; `git diff --check` and HTML ID checks passed.
- Browser-tested a saved sample-log record and a manual record without a snapshot. The former restored its status counts/codes, deep metrics, and clients; the latter replaced the previous log values with its own incident details and clear unavailable states.
- Re-ran both main-thread and worker analyses and confirmed the selected-record panels remained synchronized. Cache Storage showed `logpulse-102-v12`.

