# LogPulse — CSC413-8 Lab Exercise 2

LogPulse is an interactive web server log analyser dashboard. It helps an on-call operator prioritise incidents by parsing Nginx/Apache-style access logs, calculating latency and error patterns, and retaining the latest report locally.

## Run it

```bash
npm install
npm run build:css
```

Open `index.html` in the latest Google Chrome through a local web server for full API support. The app uses browser native APIs and does not require a backend or third-party JavaScript library.

## JavaScript and Web API implementation

- **Objects, arrays, `Set`/`Map` and events:** `app.js` models analysis records as objects, processes line arrays, uses `Map` for status and endpoint aggregation, and handles file, form, preference and button events.
- **Asynchronous programming:** files are read through `File.stream()` in small chunks, while IndexedDB transactions and Web Worker messages use promises/events so the interface remains responsive even for very large logs.
- **Local Storage API:** the dark-mode and reduced-motion preferences persist after closing the browser.
- **Session Storage API:** the selected handover filter and last source are retained for the current tab.
- **IndexedDB API:** analysis records are added, retrieved on startup, updated and deleted through the `analyses` object store.
- **Geolocation API:** the location control requests permission and reports coordinates or denied/unavailable states.
- **Web Workers API:** log aggregation and the 50,000-record stress test run in a background worker.
- **Clipboard API:** the dashboard copies a concise incident summary for handover or ticket creation.

The worker performs deeper combined-log analysis: it extracts hourly traffic, peak error hours, unique endpoints and client IPs, bot traffic, transferred bytes, HTTP status by endpoint, and latency bucket data when latency fields are present. It parses combined Nginx/Apache access-log lines and uses bounded `Map` structures and counters rather than retaining every large-log line or latency value.

Large files are streamed through `File.stream()` and `TextDecoderStream`, with a short fallback for browsers that do not provide streaming. Chunked processing means a 3.3 GB file can be analysed without loading its complete contents into JavaScript memory.

The evidence filter can show 5xx failures, slow requests or clean traffic. **Reset to default view** unchecks the active filter, removes the Session Storage filter value and restores all evidence rows.

The APIs interact through one workflow: a file is processed by the worker, the resulting object is saved in IndexedDB, the current filter is kept in session storage, and display preferences remain in local storage. All storage, permission and malformed-input failures are surfaced in the interface.

## Context matrix (updated 2026-11-11)

| Context | Detection | Page change | User benefit | Rejected idea |
|---|---|---|---|---|
| Operator on a portrait phone | `(width < 48rem)` and `orientation: portrait` | `<picture>` swaps the wide workspace illustration for a warning-first portrait illustration; very small screens use a lower-resolution source | The operator sees the incident signal without downloading or scanning a wide composition | Making everything one column only; that changes layout but not priority |
| Touch user in the field | `hover: none` and `pointer: coarse` | Removes hover-only helper text and enlarges the priority and upload targets | Larger targets are easier to use while moving or under time pressure | Relying on hover tooltips, which touch users cannot discover |
| Keyboard-only operator | `:focus-visible` and `:focus-within` | Strong amber focus rings remain visible on links, radios, the email field and native audio controls | The handover can be completed without a mouse | Removing outlines for a cleaner dashboard; that hides the current control |
| User requests reduced motion | `prefers-reduced-motion: reduce` | Motion cue is replaced with a static explanation and transitions are nearly disabled | The warning keeps its meaning without causing discomfort | Hiding the warning; reduced motion should not remove incident information |
| Dark-mode night shift | `prefers-color-scheme: dark` or the Dark switch | Panels, controls and responsive images become dark while the teal/yellow signal remains visible | Reduces glare during a night handover | Inverting every color automatically; that produced weak contrast for status colors |
| Small-screen accessibility | `(width < 48rem)` and `:checked` | Accessibility switches move into a CSS-only hamburger menu; desktop keeps them inline | Keeps the header usable without crowding navigation on phones | Leaving all labels inline, which consumes navigation space |
| High-contrast preference | `prefers-contrast: more` | Cards gain stronger borders and the accent becomes darker | Separates evidence groups for users who need more contrast | Using color alone for priority; the checked state also says “PRIORITY SET” |
| Printed incident handover | `print` | Navigation, controls and media are hidden; the report becomes an A4-friendly evidence sheet and URLs are printed | A clerk can attach a useful record to a ticket | Printing the live audio and controls; they are not useful on paper |

## Container queries versus media queries

This page uses both query types because they answer different layout questions:

- **`@container`** responds to the width of a component's own containing block. The field briefing uses it to switch between its text-and-image grid and stacked layout when the briefing panel itself becomes narrow. This is the right tool for reusable components that may appear in different column widths.
- **`@media`** responds to the viewport or user environment. The page uses it for phone-sized navigation, touch/pointer behavior, portrait orientation, print output, color scheme and reduced-motion preferences. This is the right tool when the whole page or the user's device/OS context should change.

Use a container query for component layout and a media query for viewport-level or accessibility behavior; neither should be used as a substitute for the other. CSS still provides the immediate light/dark and reduced-motion presentation, while JavaScript persists those preferences.

## Native controls and preferences

- **Theme switch:** The Dark checkbox changes page variables and swaps the briefing artwork between light and dark `<picture>` elements. JavaScript persists the setting in local storage.
- **Reduced-motion switch:** The checkbox disables transitions and animations and replaces the animated cue with its static explanation. JavaScript persists the setting in local storage.
- **Mobile accessibility menu:** A native checkbox controls the hamburger menu with `:checked`; the controls remain inline on desktop.
- **Email validation:** `required` and `:user-invalid` style the email field before a handover is prepared.

All controls are native HTML inputs, labels and buttons, so they remain keyboard accessible. Preference and report state is persisted only through the documented browser storage APIs.

## Technical selector map

- **HTML5 media:** local original SVG art direction via `<picture>`, plus an original generated alert audio file with `media/incident-alert.vtt`.
- **CSS queries:** width range syntax, container query, orientation, hover/pointer, any-pointer, dark mode, high contrast, reduced motion and print.
- **Pseudo-classes:** `:has()`, `:checked`, `:focus-visible`, `:focus-within`, `:user-invalid`, `:nth-child()`, and `:not()`.
- **Pseudo-elements:** `::before`, `::after`, `::cue`, `::marker`, and `::selection`.

## Completed implementation challenges

1. **C2 — Print-ready document:** `@media print` hides navigation, upload controls, media and forms, avoids card breaks, and prints report links using `attr(href)`.
2. **C5 — Native form feedback:** the on-call email field uses `required` and `:user-invalid` for field-level styling, and JavaScript prevents submission and prepares a status message.
3. **Persistent preferences:** the header provides light/dark and reduced-motion switches using native checkboxes, `:has()` state selectors and Local Storage.
4. **Large-file processing:** access logs are decoded and processed incrementally in a Web Worker.
5. **Operational insight:** the worker reports hourly peaks, error peaks, top clients, bot traffic, transferred bytes and endpoint status distribution.
6. **Incident handover:** the Clipboard API copies a concise text summary for tickets or live handovers.

## Media assets and credits

All assets in `media/` were created for this submission:

- `incident-wide.svg`, `incident-phone.svg`, and `incident-phone-low.svg`: original dark-theme responsive illustrations.
- `incident-wide-light.svg`, `incident-phone-light.svg`, and `incident-phone-low-light.svg`: light-theme variants of the responsive illustrations.
- `incident-alert.wav`: original six-second alert cue generated for this page.
- `incident-alert.vtt`: original WebVTT captions with separate `system` and `operator` speakers.

If replacing these with stock media, use openly licensed sources such as [Unsplash](https://unsplash.com/), [Pexels](https://www.pexels.com/), [Pixabay](https://pixabay.com/), or [Wikimedia Commons](https://commons.wikimedia.org/). Download the file, check its licence, and record the creator, source URL and licence in this section before submission. Do not hotlink an unverified asset.

## Browser notes

Chrome is the reference browser. Current Firefox and Safari support the main media queries and native controls, but `::cue()` speaker selectors and some newer range/container-query combinations should be checked in Chrome during the walkthrough.

## Test checklist

- **Persistent preferences:** enable Dark or Reduce motion, close and reopen the browser, and confirm the preference remains selected.
- **Session filter:** select an evidence filter, reload within the same tab, and confirm it is restored. Open another tab and confirm session state is not shared.
- **IndexedDB CRUD:** process a log, close and reopen the application to verify automatic retrieval, use the browser database tools to update/delete records if required, and retry startup.
- **Location:** grant permission and confirm coordinates appear; deny permission and confirm the denied state remains visible.
- **Worker:** run the 50,000-record stress test and confirm the page remains responsive while `worker-status` reports completion.
- **Large log:** choose `access.log`, confirm the status changes to chunked processing, and verify malformed-line count and deep-analysis cards after completion.
- **Clipboard:** copy the report summary and confirm it is usable as plain text; deny clipboard permission to verify error handling.
