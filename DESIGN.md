# DUDE POKER — Design System

Minimalist, high-contrast dark interface inspired by **Poker Arena**. Zero neon glows, zero emoji clutter, zero heavy gradients or nested card-in-card noise.

---

## 1. Color Tokens

| Token | Value | Usage |
| :--- | :--- | :--- |
| `--bg-canvas` | `#0B0E13` | Deep obsidian root background & top bar |
| `--bg-panel` | `#12161E` | Sidebars, lobby rows, seat pills, modals, drawers |
| `--bg-surface` | `#181D27` | Interactive controls, presets, inputs |
| `--felt-poker` | `#161C24` | Matte dark graphite poker felt with radial vignette |
| `--felt-blackjack` | `#0F2B1E` | Matte dark emerald blackjack felt with radial vignette |
| `--border-hairline` | `rgba(255, 255, 255, 0.08)` | 1px structural borders |
| `--border-hover` | `rgba(255, 255, 255, 0.16)` | Interactive hover borders |
| `--text-primary` | `#F3F5F8` | Primary labels, active values |
| `--text-secondary` | `#8E97A6` | Secondary metadata, blinds, subtitles |
| `--text-muted` | `#586170` | Watermarks, disabled states |
| `--accent-gold` | `#E5B85B` | Logo mark, intro ring/chip, Dealer (`D`) puck, winner accent |
| `--action-fold` | `#E55A5A` | Soft coral-red Fold / Leave action |
| `--action-call` | `#FFFFFF` | Pure white Call pill (`#0B0E13` text) |
| `--action-check` | `#1E2430` | Matte graphite Check pill (`#F3F5F8` text) |
| `--action-raise` | `#4F8CFF` | Crisp royal blue Raise / Hit action |
| `--status-positive` | `#34B36E` | Positive deltas, win rate, Blackjack 3:2 |

---

## 2. Typography

- **Primary UI & Numeric:** `Inter`, `-apple-system`, `BlinkMacSystemFont`, `sans-serif`
- **Display / Headings:** `Manrope`, `Inter`, sans-serif
- **Numeric Rule:** All stacks, pots, bets, timers, and stats MUST use `font-variant-numeric: tabular-nums` so numbers never jitter.
- **Tracked Eyebrows:** `text-[11px] uppercase tracking-[0.25em]` for splash & preloader captions.

---

## 3. Radii & Elevation

- **Panels / Modals / Drawers:** `16px` (`rounded-2xl`)
- **Action Pills & Seat Cards:** `14px` (`rounded-[14px]`)
- **Presets / Inputs / Small Buttons:** `10px` (`rounded-[10px]`)
- **Avatars / Chips / Dealer Puck:** `9999px` (`rounded-full`)
- **Borders:** `1px solid rgba(255, 255, 255, 0.08)` — soft ambient drop shadows only, never colored neon glows.

---

## 4. Layout & Breakpoints

- **Strict `100dvh` Table View:** Zero vertical scrollbars on both desktop and mobile game tables.
- **Desktop (`>= 1024px`):**
  - Top bar (`56px`): Logo, mode/section links, player balance & sound controls.
  - 3-column grid: Left Sidebar (`240px`, session stats & table controls) · Center Stage (horizontal oval felt + fixed `124px` bottom action dock `max-w-[560px]`) · Right Sidebar (`260px`, History / Reactions tabs + Leave button).
- **Mobile (`< 1024px`):**
  - Vertical portrait oval felt with dedicated `PORTRAIT_COORDS` seat map.
  - Sidebars collapse into top-bar drawer triggers (`Stats`, `History`).
  - Bottom thumb-zone action bar with fixed height.

---

## 5. Motion Principles

- **Splash Screen:** Gentle levitation + desktop mouse parallax on 2 angled cards and gold poker chip; calm breathing prompt (`opacity 0.45 → 1 → 0.45`, `2.5s ease-in-out`); ~1.65s concentric ring preloader shown once per session (`sessionStorage`).
- **Gameplay:** Crisp Framer Motion card deal/flip (`rotateY`), smooth chip-to-pot and pot-to-winner transitions, `Telegram.WebApp.HapticFeedback` on mobile turns & wins.
