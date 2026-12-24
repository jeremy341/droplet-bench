# Droplet Bench design system

Visual contract: [Orchard redesign spec](../../docs/superpowers/specs/2026-11-28-orchard-visual-redesign-design.md) for layout and spacing. Colours, fonts and radii follow the MIRA website, which replaces the Orchard palette. Runtime and layout decisions in the [console spec](../../docs/superpowers/specs/2026-11-17-instrument-console-design.md) still apply.

## Design read

A calm, light instrument console for a Windows bench PC, using the MIRA website's palette and type. An operator should read the selected board, output state, and live measurements at a glance, with one blue accent.

**Signature.** The instrument strip stays in the same place on every page. It pairs the selected board and COM port with connection and output status in one readout. Below it, a rose rule and indent connect each driver to its channel rows. Board and channel identifiers match in Workspace, charts, and command messages.

**System.** React, Vite and Tailwind v4, with one CSS variable source for tokens in `desktop/src/styles/theme.css`. Lucide icons, ECharts plots. Bundle fonts locally for offline use.

## Color

Source: the MIRA website (https://mira-vision.vercel.app/de). Light only, because the site has no dark mode.

| Role | Hex | Application |
| --- | --- | --- |
| Canvas | #FFFFFF | App background |
| Sunken | #F3F5FB | Input wells, sidebar board card, table heads |
| Hover | #E8EDF9 | Hover fill |
| Tint | #EEF2FD | Selected nav row |
| Rule | #E2E7F3 | Dividers and surface outlines |
| Rule strong | #B3BDD6 | Input focus, emphasised boundaries |
| Ink | #141824 | Titles, labels, readings |
| Ink soft | #475069 | Body and secondary text |
| Ink faint | #626B85 | Captions, placeholders, section labels |
| Accent | #4565B6 | Primary action, focus, selected marker |
| Accent strong | #324F9C | Selected text, links |
| Confirmed | #2A7F45 | Confirmed state, always with a label |
| Attention | #B38600 on #FFF8E1 | Pending, stale, uncertain, always with a label |
| Fault | #B1282B | Fault text and stop actions |

Use colour plus text or shape for every operational state. Chart series: accent first, then the MIRA class palette (#2457C5, #66778A, #F2C230 with ink #B38600, #2A7F45).

## Typography and density

| Role | Spec |
| --- | --- |
| Page title | Plus Jakarta Sans Variable, 30/36 px, 700, tracking -0.02em |
| Section title | Plus Jakarta Sans Variable, 18/24 px, 600 |
| Body and controls | Plus Jakarta Sans Variable, 14/22 px, 500 |
| Captions and labels | Plus Jakarta Sans Variable, 12/16 px, 500 |
| IDs, flow, pressure, voltage, timing | Space Mono, tabular, 13/18 px; 22/28 px for focal readings |

Font files are bundled with the app. Confirm their licences before bundling. Use sentence case and show units beside values. Controls are at least 40 px tall; touch targets are at least 44 px. Content is capped at 70rem (MIRA canvas) and centred.

## Shape and elevation

- Radii: controls 10 px, cards 12 px, sheets 16 px. Pills are reserved for toggle switches and status dots.
- Elevation: 1 px rule plus a blue-tinted raised shadow on surfaces. Floating shadow only for menus and dialogs. Do not nest cards.
- Focus: 2 px accent ring with 2 px offset.

## Motion

| Trigger | Behaviour |
| --- | --- |
| Hover or press on ordinary controls | 80 ms background/border change. No scaling. |
| Route, tab, shortcut, board selection, focus | Immediate. Keep instruments visible and anchored. |
| Occasional pointer opening of a noncritical popover | 120 ms opacity, up to 4 px offset. Exit in 80 ms. |
| Start, stop, ACK, stale link, error, recording | Immediate text/icon change. Pending label stays until the command resolves. |
| Chart samples, camera frames, splitter, sliders | Direct updates. No interpolation for visual effect. |

Use Orchard's spring curve only for nav-pill and press feedback. Remove fades and translations under reduced motion, but keep live data, direct manipulation, and status updates. No route wipes, pulsing status indicators, animated counters, looping decoration, or animation that delays an action.

## Copy and layout rules

Use visible verbs and precise objects such as Connect board, Start logging, and Stop CH2. Report the outcome the software knows, such as Awaiting board acknowledgement and Output unknown. Use typography and alignment for hierarchy. Layout: a rounded inset rail (familiar page names grouped by workflow), the instrument strip, a page banner with one primary action, then a wide content panel with an aside for readouts and command results on wide windows.

Prohibited: gradients behind data, generic KPI card grids, nested rounded cards, repeated badges and eyebrow labels, oversized headers, decorative illustrations, floating glass panels over data, and default shadcn styles in the release theme. Charts and microscope images are the visual emphasis where the task requires them.

## Visual acceptance criteria

- Light and dark both pass WCAG 2.2 AA for body text and status labels. Verify non-text contrast on chart marks and focus boundaries. [W3C non-text contrast guidance](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)
- Pumps: a whole driver and its channels read as one group, and the topology is obvious at a glance.
- Sensors: plot and readouts take more space than headers and chrome.
- Command failure, awaiting-ack, output-unknown, and disconnected states each have a distinct label and color, checked in light and dark.
- Compare both screens and the failure states at the 1400 px baseline and at half-width Workspace panels before approving shared component styling.
