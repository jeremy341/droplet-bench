# FluidicStudio visual redesign to the Orchard system

Status: proposed for review. Palette, typography and radii are superseded by the MIRA website values in `.ulpi/design/DESIGN.md`. This document keeps the Orchard layout and spacing rules. Supersedes the visual direction in [2026-11-17-instrument-console-design.md](2026-11-17-instrument-console-design.md). The runtime and migration decisions in that spec (Tauri host, Python adapter, loopback API, shutdown rules) are unchanged. Only the visual system, layout, and component styling change.

Reference: Hack Club Orchard, commit `acf186d8de5312146dc0d359f7c6f66173f76e22`, `apps/frontend/src/lib/design/tokens.css` and `scales.css`. Orchard code and assets are not copied. FluidicStudio keeps its own name, mark, and copy.

## Intent

Give FluidicStudio the warm, rounded, layered look of Orchard while keeping the bench-instrument information density. The operator should read board, channel, and output state at a glance, on a light blush ground, with consistent rounded surfaces and one rose accent.

## Palette (verified from Orchard `scales.css`)

Light, `:root`:

| Token | Value | Use |
| --- | --- | --- |
| `--bg-app` | `#F7EEEE` (`neutral-app`) | Canvas |
| `--bg-surface` | `#FFFAFA` (`neutral-surface`) | Work areas, inputs, dialogs |
| `--bg-raised` | `#FFFBFB` (`neutral-raised`) | Raised cards, popovers |
| `--bg-hover` | `#F2E6E6` (`neutral-2`) | Hover fill |
| `--bg-active` | `#EDDFDF` (`neutral-3`) | Pressed / selected neutral fill |
| `--border-default` | `#EDDEDD` (`neutral-border`) | Dividers and surface outlines |
| `--border-strong` | `#D8CBCB` (`neutral-5`) | Input borders, focused group edges |
| `--text-default` | `#221E1E` (`neutral-10`) | Titles, labels, readings |
| `--text-muted` | `#594F50` (`neutral-9`) | Units, secondary text |
| `--text-faint` | `#877C7C` (`neutral-8`) | Disabled and placeholder text |
| `--accent` | `#DF3047` (`accent-7`) | Primary action, selected marker, first chart series |
| `--accent-hover` | `#C42B3E` (`accent-8`) | Primary hover |
| `--accent-text` | `#AD2C3A` (`accent-9`) | Links and accent text on light |
| `--accent-subtle` | `#F8EDED` (`accent-2`) | Selected row / nav pill background |
| `--on-accent` | `#FFFFFF` | Text on accent |

Dark, `:root.dark` and `prefers-color-scheme: dark` when no explicit theme is set:

| Token | Value |
| --- | --- |
| `--bg-app` | `#180C0D` |
| `--bg-surface` | `#1C1111` |
| `--bg-raised` | `#241919` |
| `--border-default` | `#2F2222` |
| `--text-default` | `#F2ECEC` |
| `--text-muted` | `#A19594` |
| `--accent` | `#EB4B58` |
| `--accent-subtle` | `#321A1A` |

Semantic states keep Orchard's status scales, with a text label or icon in every case:

| State | Light solid | Light bg | Dark solid |
| --- | --- | --- | --- |
| Success / output on confirmed | `green-7` `#279753` | `green-2` `#DEF8E3` | from `green` dark scale |
| Warning / awaiting ack | `amber-solid` `#A16C00` | `amber-2` `#F8EFE2` | from `amber` dark scale |
| Error / stop / output unknown | `red-solid` `#E42933` | `red-2` `#F8EDEC` | from `red` dark scale |
| Info | `blue` scale | `blue-2` | from `blue` dark scale |

Do not add a second accent. Rose is the only selection and primary color. Red is reserved for stop, error, and unknown-output states.

## Shape, type, spacing

- Radii (Orchard `tokens.css`): `xs` 6 px, `sm` 8 px, `md` 10 px, `lg` 14 px, `xl` 18 px, `2xl` 22 px. Controls use `md`. Cards and panels use `lg` or `xl`. Dialogs use `2xl` at most. Pill (`999px`) is allowed only for toggle switches and status dots.
- Type: Plus Jakarta Sans for interface text, JetBrains Mono for channel IDs, flow, pressure, voltage, and timing readouts so digits do not shift. Scale: display 32 px, title-1 24 px, title-2 20 px, title-3 17 px, headline 15 px, body 14 px, callout 13 px, caption 12 px, micro 11 px. Weights 450 / 550 / 650 / 800. Tracking -0.012em on titles and headlines.
- Font delivery: bundle the font files with the app (Tauri resources). Do not fetch fonts at runtime, since the app must run offline. This is an assumption to verify: the Orchard fonts were taken from the earlier Abi Vault spec and not yet confirmed in Orchard's source.
- Spacing: use Orchard `space` scale (4, 8, 12, 16, 20, 24, 32, 40, 48, 64 px). Page gutter 24 px, section gap 16 px, card padding 16 px.
- Elevation: `elev-1` is a 1 px border plus a faint 1 px shadow. `elev-3` (floating) is reserved for menus and command results. Do not nest elevated cards.

## Layout

- Workspace shell: an inset rounded rail (`xl` radius, 8 px inset from window edges) holds the board/COM selector at top, a search field, grouped navigation, and the connection status at the bottom. Active nav uses a rose-subtle pill.
- Instrument strip: the selected board, COM port, connection state, and output state stay in one bar at the top of the main canvas on every page, as in the console spec.
- Page banner: title, one-line context, and one primary action. Strong rose banner on Workspace only. Dense pages (Pumps, Sensors, Logs) use a quiet banner with no fill.
- Content: a wide main panel for plots, tables, and channel rows, with an aside for readouts and command results when the window is wide enough. Stack the aside below content under the existing half-width threshold.

## Components

- Buttons: default is a surface with a 1 px border and `md` radius. Primary is rose, one per section. Danger is red and only for stop and recovery actions. Do not create separate Start and Stop buttons next to an ON/OFF switch that already performs the transition.
- Switches and numeric controls: keep the ON/OFF switch as the output control. Slider and spin box show the same value.
- Driver and channel grouping: a driver row with a 2 px rose left rule, channel rows indented beneath. Same identifiers used in Workspace, plots, and command messages.
- Status: text label plus dot. Dots may be circles. Labels are not pills.
- Plots: ECharts with the palette above; series 1 is rose, other series use the Orchard hue scale in order. Text and table equivalent available.
- Dialogs and menus: `lg`-`2xl` radius, `elev-3` or `elev-4`, glass only over the canvas and only if text contrast stays at WCAG AA.

## Motion and texture

- Use Orchard's spring curve for nav-pill and press feedback only. No ambient loops. Honor `prefers-reduced-motion`.
- No background grain or gradients behind data.

## Acceptance

- Light and dark both pass WCAG AA for body text and status labels.
- Focus ring: `accent-7` at 24 % alpha, 2 px, 2 px offset.
- Desktop baseline (1440 px) and a half-width Workspace panel both show all controls and readouts without clipping.
- Command failure, awaiting-ack, output-unknown, and disconnected states each have a distinct label and color, and are checked in light and dark.
- Compare Pumps and Sensors against the Acceptance list in [DESIGN.md](../../../.ulpi/design/DESIGN.md) before approving shared component styling.

## Out of scope

- Changes to pump, serial, waveform, camera, or analytics behavior.
- Orchard logos, product copy, or code.
- Changes to the Tauri/FastAPI migration decisions.

## Open items

- Confirm the Plus Jakarta Sans and JetBrains Mono font files and licenses before bundling.
- Confirm the status hue scales for dark mode from `scales.css` when implementing.
- The current PyQt `style.qss` and `ui/design_tokens.py` are not changed by this spec. Apply the palette to the Qt build only if the interim PyQt restyle is chosen later.
