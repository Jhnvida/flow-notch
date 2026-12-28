# FlowNotch — Design System (`v5.0`)

> Single source of truth for **FlowNotch** (Windows 10/11 Tauri v2 desktop overlay).
> Direction: **Monochrome Architectural Glass** — hardware-coupled smoked glass with specular edge definition, zero chromatic noise, and native Windows 11 typography.

---

## Principles

1. **Physical Edge Integration:** The notch anchors at `0 px` to any of 8 monitor edges via concave `clip-path: path(...)` ears.
2. **Calibrated Monochrome Glass:** Depth comes from restrained translucency (`--notch-opacity`), optical top-edge rim highlights (`--rim-specular`), and crisp surface elevation steps — never milky glassmorphism or colored ambient glows.
3. **Strict Monochrome Hierarchy:** All module states (Media, Shelf, Focus) use calibrated neutral luminance and contrast (≥ 4.5:1 WCAG AA). Color (`--accent-destructive`) is reserved strictly for destructive actions and inline errors.
4. **Earned Clarity:** The active header tab reveals its text label inline beside its icon; empty states omit disabled chrome and guide the user directly.

---

## Colors

Defined in `src/styles/tokens.css` under `[data-theme="smoked"]` (primary dark) and `[data-theme="crystal"]` (clean light).

| Token                           | Smoked (Dark)                                | Crystal (Light)                                   | Role                                             |
| :------------------------------ | :------------------------------------------- | :------------------------------------------------ | :----------------------------------------------- |
| `--notch-fill`                  | `rgba(8, 8, 10, var(--notch-opacity, 0.94))` | `rgba(246, 246, 248, var(--notch-opacity, 0.94))` | Outer chassis and concave ears                   |
| `--surface-card`                | `rgba(255, 255, 255, 0.055)`                 | `rgba(18, 18, 22, 0.045)`                         | Semantic cards (Settings, Shelf, EmptyState)     |
| `--surface-control`             | `rgba(255, 255, 255, 0.085)`                 | `rgba(18, 18, 22, 0.075)`                         | Secondary buttons, tracks, pill containers       |
| `--surface-control-hover`       | `rgba(255, 255, 255, 0.135)`                 | `rgba(18, 18, 22, 0.115)`                         | Interactive hover state                          |
| `--surface-control-active`      | `rgba(255, 255, 255, 0.19)`                  | `#ffffff`                                         | Active segment, sliding indicator, pressed state |
| `--border-subtle`               | `rgba(255, 255, 255, 0.085)`                 | `rgba(18, 18, 22, 0.09)`                          | Internal dividers and card hairlines             |
| `--border-strong`               | `rgba(255, 255, 255, 0.15)`                  | `rgba(18, 18, 22, 0.16)`                          | Emphasized borders and active outlines           |
| `--rim-base` / `--rim-specular` | `rgba(255,255,255,0.08)` / `0.16`            | `rgba(18,18,22,0.09)` / `0.24`                    | Outer chassis keyline and drag/alert rim         |
| `--ink-primary`                 | `#f4f4f6`                                    | `#141418`                                         | Primary headings, active labels, icons           |
| `--ink-secondary`               | `#a6a6ae`                                    | `#4a4a52`                                         | Supporting copy, inactive controls               |
| `--ink-tertiary`                | `#82828b`                                    | `#666670`                                         | Metadata, timestamps, section headers (≥ 4.5:1)  |
| `--btn-primary-bg` / `fg`       | `#f4f4f6` / `#09090b`                        | `#141418` / `#f6f6f8`                             | Primary CTA (single per view)                    |
| `--accent-destructive`          | `#e05252`                                    | `#c43131`                                         | Destructive actions and inline errors only       |

---

## Typography

Native Windows 11 variable font stack with zero external font latency (`src/styles/tokens.css`):

- `--font-display`: `"Segoe UI Variable Display", "Segoe UI Variable", "Segoe UI", system-ui, sans-serif`
- `--font-sans`: `"Segoe UI Variable Text", "Segoe UI Variable", "Segoe UI", system-ui, sans-serif`
- `--font-mono`: `"Cascadia Mono", "Consolas", ui-monospace, monospace` (keycaps only)
- Tabular numerals (`.tabular-nums`) required on timers, timestamps, percentages, and counters.

| Level       |  Size   |    Weight     |  Tracking  | Usage                                                 |
| :---------- | :-----: | :-----------: | :--------: | :---------------------------------------------------- |
| **Display** | `28 px` |     `500`     | `-0.03em`  | Focus timer (`--font-display`)                        |
| **Title**   | `14 px` |     `600`     | `-0.015em` | Track title, EmptyState title                         |
| **Body**    | `13 px` | `400` / `500` | `-0.005em` | Artist, file names, settings rows, primary buttons    |
| **Meta**    | `11 px` | `400` / `500` |   `0em`    | Active tab label, timestamps, presets, section titles |

---

## Layout & Dimensions

4/8 pt spatial grid (`p-3.5 = 14 px` expanded inner padding, header `h-7 = 28 px`, footer `h-8 = 32 px`).

| State / Surface             |        Horizontal         |         Vertical          | Outer Radius |
| :-------------------------- | :-----------------------: | :-----------------------: | :----------: |
| Idle (`idle`)               |        `116 × 32`         |        `32 × 116`         |   `14 px`    |
| Compact (Media / Volume)    |        `240 × 32`         |        `32 × 240`         |   `14 px`    |
| Compact Duo (Media + Focus) |        `288 × 32`         |        `32 × 288`         |   `14 px`    |
| Expanded Modules (3)        |        `408 × 188`        |        `408 × 188`        |   `24 px`    |
| Settings (inline)           | `408 × min(404, vh - 48)` | `408 × min(404, vh - 48)` |   `24 px`    |

Inner radius scale: `--radius-xs: 6px`, `--radius-sm: 8px`, `--radius-md: 12px`, `--radius-lg: 16px`, `--radius-pill: 9999px`.

---

## Components

Reusable primitives in `src/components/ui/` (React 19, native `ref` props, explicit variants):

- `Button` (`src/components/ui/Button.tsx`): `variant="primary" | "secondary" | "ghost" | "icon"`, `size="sm" | "md"`. Circular icon targets (`w === h`).
- `SegmentedControl` (`src/components/ui/SegmentedControl.tsx`): GSAP sliding pill indicator, keyboard accessible.
- `Switch` (`src/components/ui/Switch.tsx`): Accessible `role="switch"` monochrome toggle.
- `Slider` (`src/components/ui/Slider.tsx`): Accessible `role="slider"` (`variant="track"` for media scrubber, `variant="bar"` for opacity).
- `SurfaceCard` (`src/components/ui/SurfaceCard.tsx`): Elevated surface container (`--surface-card` + `--border-subtle`).
- `EmptyState` (`src/components/ui/EmptyState.tsx`): Centered icon + title + description + optional action slot.
- `StatusBadge` (`src/components/ui/StatusBadge.tsx`): Monochrome status indicator with subtle luminance differentiation.
- `CrossfadeImage` (`src/components/ui/CrossfadeImage.tsx`): 200 ms crossfade for media artwork.

Shell architecture in `src/components/notch/`:

- `NotchShell`: Concave `clip-path` chassis, specular rim SVG, drag-to-anchor, GSAP morph.
- `NotchHeader`: Tablist with expanding active-tab label, contextual Focus mini-pill, inline Volume HUD, Settings toggle.
- `CompactNotchView`: All collapsed HUD states (Idle, Media, Focus, Duo, Volume, Alerts).
- `OverlayStage`: Thin orchestrator connecting Tauri events and Zustand stores to the shell.

---

## Motion & Accessibility

- **GSAP + CustomEase (`src/styles/motion.ts`):** All transitions `< 280 ms` (`EASE_SNAP`, `EASE_MORPH`, `EASE_SETTLE`, `EASE_EXIT`), `HOVER_INTENT_MS = 165 ms`.
- **Keyboard & Preferences:** Global `:focus-visible` (`2 px solid var(--rim-focus)`), arrow-key navigation in tablist/menu/sliders, `Esc` to collapse, full support for `prefers-reduced-motion`, `prefers-reduced-transparency` (forces opaque solid surfaces and `blur(0px)`), and `prefers-contrast: more`.
