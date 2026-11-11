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
