# Design system

## North-stars

1. **Calm**. The forecast is the hero — chrome must disappear.
2. **Truthful**. Show data quality (cache age, provider, confidence) when relevant. Never invent numbers.
3. **Touchable**. Every interactive target ≥ 44 pt mobile, ≥ 32 px web.
4. **Anywhere**. Works in low-bandwidth, RTL, and small screens (≤ 320 px) without a layout break.

## Color tokens

Defined in `apps/web/app/globals.css` and mirrored in Flutter `app_theme.dart`. Always reference tokens, never literal hex values in components.

| Token | Dark | Light | Use |
|---|---|---|---|
| `bg`         | `#0A0F1C` | `#F8FAFC` | page background |
| `fg`         | `#F8FAFC` | `#0F172A` | primary text |
| `muted-fg`   | rgba 65%  | rgba 45%  | secondary text |
| `card`       | rgba 6%   | `#FFFFFF` | glass surfaces |
| `border`     | rgba 10%  | `#E2E8F0` | hairlines |
| `primary`    | `#38B6FF` | `#0EA5E9` | call-to-action |
| `accent`     | gradient  |           | highlight |
| `danger`     | `#EF4444` | `#DC2626` | severe alerts |
| `warning`    | `#F59E0B` | `#D97706` | moderate alerts |

Condition gradients live in `packages/shared/src/utils/conditions.ts` — a single source of truth.

## Typography

- Display: **Manrope** (200/500), tabular numerals always on for temperature.
- UI:      **Inter** (regular/medium), with stylistic sets `ss01,cv05,cv10`.
- Min body 14px web / 13sp mobile. Line-height 1.4 minimum.

## Motion

- `fade-up`: 380ms `cubic-bezier(0.22, 1, 0.36, 1)` for first paint of cards.
- `shimmer`: 2s linear infinite on skeletons.
- Weather background: 30s loop, GPU-cheap (gradient + 1 blur blob).
- Pause animations when `prefers-reduced-motion: reduce` or page hidden.

## Glassmorphism rules

1. Always set `border: 1px solid hsl(0 0% 100% / 0.1)` and `backdrop-blur: 24px`.
2. Inner gradient `from-white/10 to-transparent` on top, never on bottom (light source up-left).
3. Don't stack more than 2 glass layers — content stops being legible.
4. RTL pages: mirror the inner gradient angle (`bg-gradient-to-br` → `to-bl`).

## Iconography

- Lucide icons web, Material symbols mobile. Same condition mapping in both.
- Stroke width 1.25 (display) / 1.75 (UI), never 2 — too heavy for premium look.

## Information density

```
   ┌─────────────────────────┐
   │ place name (small caps) │
   │                         │
   │     14°C  (hero)        │ ← 56-72px display, tabular
   │     feels like 12°      │
   │                         │
   │ [W] [H] [P]             │ ← 3-up stat row
   └─────────────────────────┘
```

## Empty states

Every async surface has 4 states: loading (skeleton), success, error (retry button), empty (illustration + suggestion). Never show a spinner for >800ms without a skeleton fallback.

## Accessibility

- All non-text contrast ≥ 3:1 against background.
- Text contrast ≥ 4.5:1 for body, ≥ 3:1 for ≥18pt.
- All interactive elements keyboard-reachable, visible focus ring (no `outline: none` without replacement).
- Live regions for newly arriving alerts (`role="status"` polite, `role="alert"` for severe).
- Reduced motion path for every animation.

## Screen catalog (MVP+v1)

1. Onboarding (3 panels: location, units, language).
2. Home dashboard.
3. City search (modal/sheet).
4. Forecast detail (per place: hourly + daily + AQ + alerts).
5. Radar fullscreen.
6. Compare cities (multi-column grid, swipe between).
7. Favorites list.
8. Alerts list.
9. AI summary modal.
10. Settings (language, units, notifications, premium).
11. Premium paywall.
12. Mobile widgets (S/M/L sizes).
