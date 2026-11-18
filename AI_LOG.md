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
