# LogPulse — CSC413-8 Lab Exercise 2

LogPulse is a CSS-only web server log analyser dashboard. The media briefing is designed for an on-call operator who needs to prioritise an incident quickly, not for a generic gallery.

## Run it

```bash
npm install
npm run build:css
```

Open `index.html` in the latest Google Chrome. No JavaScript, script tag, inline event handler, or JavaScript library is used.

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

Use a container query for component layout and a media query for viewport-level or accessibility behavior; neither should be used as a substitute for the other. The light/dark and reduced-motion switches are CSS-only controls using `:has()` and do not require JavaScript.

## CSS-only controls

- **Theme switch:** The Dark checkbox changes page variables and swaps the briefing artwork between light and dark `<picture>` elements.
- **Reduced-motion switch:** The checkbox disables transitions and animations and replaces the animated cue with its static explanation.
- **Mobile accessibility menu:** A native checkbox controls the hamburger menu with `:checked`; the controls remain inline on desktop.
- **Email validation:** `required` and `:user-invalid` style only the email field. No generated success or error messages are inserted while typing.

All controls are native HTML inputs and labels, so they remain keyboard accessible without JavaScript. The browser's current page state is intentionally not persisted after a reload.

## Technical selector map

- **HTML5 media:** local original SVG art direction via `<picture>`, plus an original generated alert audio file with `media/incident-alert.vtt`.
- **CSS queries:** width range syntax, container query, orientation, hover/pointer, any-pointer, dark mode, high contrast, reduced motion and print.
- **Pseudo-classes:** `:has()`, `:checked`, `:focus-visible`, `:focus-within`, `:user-invalid`, `:nth-child()`, and `:not()`.
- **Pseudo-elements:** `::before`, `::after`, `::cue`, `::marker`, and `::selection`.

## Completed challenges

1. **C2 — Print-ready document:** `@media print` hides navigation, upload controls, media and forms, avoids card breaks, and prints report links using `attr(href)`.
2. **C5 — CSS-only form feedback:** the on-call email field uses `required` and `:user-invalid` for field-level styling. There is no JavaScript submit handler.
3. **CSS-only preferences:** the header provides light/dark and reduced-motion switches using native checkboxes and `:has()` state selectors.

## Media assets and credits

All assets in `media/` were created for this submission:

- `incident-wide.svg`, `incident-phone.svg`, and `incident-phone-low.svg`: original dark-theme responsive illustrations.
- `incident-wide-light.svg`, `incident-phone-light.svg`, and `incident-phone-low-light.svg`: light-theme variants of the responsive illustrations.
- `incident-alert.wav`: original six-second alert cue generated for this page.
- `incident-alert.vtt`: original WebVTT captions with separate `system` and `operator` speakers.

If replacing these with stock media, use openly licensed sources such as [Unsplash](https://unsplash.com/), [Pexels](https://www.pexels.com/), [Pixabay](https://pixabay.com/), or [Wikimedia Commons](https://commons.wikimedia.org/). Download the file, check its licence, and record the creator, source URL and licence in this section before submission. Do not hotlink an unverified asset.

## Browser notes

Chrome is the reference browser. Current Firefox and Safari support the main media queries and native controls, but `::cue()` speaker selectors and some newer range/container-query combinations should be checked in Chrome during the walkthrough.
