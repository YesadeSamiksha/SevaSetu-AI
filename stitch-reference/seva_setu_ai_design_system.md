---
name: "Seva Setu AI — Enterprise SaaS Design System"
description: "Clean, calm, light-themed B2B SaaS design system for Seva Setu AI, balancing deep navy typography, muted blue primary actions, and subtle teal intelligence highlights."
---

## Overview

Seva Setu AI is a multilingual customer support and workforce intelligence platform built to turn customer complaints into fast, reliable resolutions. The interface is calm, trustworthy, and implementation-ready—inspired by Linear, Stripe, and Intercom—with crisp light surfaces, clear visual hierarchy, and zero decorative clutter.

### Do's and Don'ts

- **Do** use light surfaces (`#F8FAFC` page background, `#FFFFFF` cards) paired with thin `#E5EAF1` borders and deep navy `#172033` typography.
- **Do** use restrained, soft shadows only for elevated overlays, dropdowns, or the hero product preview.
- **Do** use simple outline icons (`Material Symbols Outlined` at `wght: 300..400`) and consistent rounded corners.
- **Don't** use dark mode, heavy drop shadows, glassmorphism (`backdrop-blur`), excessive gradients, colorful illustrations, oversized cards, or unnecessary animations.

## Colors

The palette is anchored by a muted enterprise blue (`#3157D5`) for primary actions and navigation focus, paired with a subtle teal (`#0F9D85`) for AI resolution indicators and positive intelligence signals. Typography uses deep navy (`#172033`) and slate (`#64748B`) over `#F8FAFC` and `#FFFFFF` surfaces with `#E5EAF1` borders.

```yaml
colors:
  primary: "#3157D5"
  on-primary: "#FFFFFF"
  primary-hover: "#2646B3"
  on-primary-hover: "#FFFFFF"
  primary-container: "#EFEFFF"
  on-primary-container: "#172033"
  accent: "#0F9D85"
  on-accent: "#00201A"
  accent-text: "#006B5A"
  accent-container: "#E6F7F4"
  on-accent-container: "#00382E"
  background: "#F8FAFC"
  on-background: "#172033"
  surface: "#FFFFFF"
  on-surface: "#172033"
  surface-subtle: "#F1F5F9"
  on-surface-subtle: "#172033"
  dark-text: "#172033"
  secondary-text: "#64748B"
  border: "#E5EAF1"
  border-strong: "#CBD5E1"
  success: "#006B5A"
  on-success: "#FFFFFF"
  success-container: "#E6F7F4"
  on-success-container: "#00382E"
  warning: "#B45309"
  on-warning: "#FFFFFF"
  warning-container: "#FEF3C7"
  on-warning-container: "#78350F"
  error: "#BA1A1A"
  on-error: "#FFFFFF"
  error-container: "#FFEDEA"
  on-error-container: "#410002"
  info: "#3157D5"
  on-info: "#FFFFFF"
  info-container: "#EFEFFF"
  on-info-container: "#002682"
```

## Typography

**Red Hat Text** provides geometric clarity and authority for display headings and section titles, **Lato** delivers high legibility across dense ticket tables, forms, and customer portal copy, and **Source Code Pro** formats ticket IDs, SLA timers, and telemetry metrics with `tabular-nums`.

```yaml
typography:
  display-lg:
    fontFamily: "Red Hat Text"
    fontSize: 44px
    fontWeight: 600
    lineHeight: 52px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Red Hat Text"
    fontSize: 32px
    fontWeight: 600
    lineHeight: 38px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Red Hat Text"
    fontSize: 32px
    fontWeight: 600
    lineHeight: 40px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Red Hat Text"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 32px
    letterSpacing: -0.15px
  headline-sm:
    fontFamily: "Red Hat Text"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: 0px
  title-md:
    fontFamily: "Lato"
    fontSize: 16px
    fontWeight: 700
    lineHeight: 24px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Lato"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Lato"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Lato"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Lato"
    fontSize: 14px
    fontWeight: 700
    lineHeight: 20px
    letterSpacing: 0px
  label-md:
    fontFamily: "Lato"
    fontSize: 12px
    fontWeight: 700
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Lato"
    fontSize: 12px
    fontWeight: 700
    lineHeight: 14px
    letterSpacing: 0.3px
  mono-sm:
    fontFamily: "Source Code Pro"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

Marketing pages use a centered container (`max-w-7xl`, 1280px) with generous vertical section rhythm and responsive 12-column CSS grids that collapse cleanly to single-column stacks on mobile (`390px`) and two-column splits on tablet (`768px`). Application dashboards use a persistent `240px` left sidebar on desktop that collapses behind a top-bar drawer toggle on mobile and tablet, paired with a fluid main workspace (`p-6` on desktop, `p-4` on mobile). All spacing follows a strict 4px/8px base grid.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 64px
  page-margin: 24px
```

## Elevation & Depth

Hierarchy relies on crisp `1px` `#E5EAF1` borders and tonal surface contrast (`#F8FAFC` canvas vs `#FFFFFF` cards) rather than heavy drop shadows. Flat cards use zero shadow by default; interactive dropdowns, popovers, and the hero product preview use a single subtle ambient shadow (`0 4px 16px -2px rgba(23, 32, 51, 0.06)`). Glassmorphism and backdrop blurs are never used.

## Shapes

Corners are consistently rounded and restrained—never pill-heavy on large containers, and never sharp-edged. Buttons and inputs use `8px` (`DEFAULT`), cards and panels use `12px` (`md`), and status badges use `9999px` (`full`) or `6px` (`sm`) for compact tags.

```yaml
rounded:
  sm: 6px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  full: 9999px
```

## Motion & Micro-interaction

Transitions are crisp, minimal, and strictly limited to `color`, `background-color`, `border-color`, `opacity`, and `transform`—never layout properties. Hover feedback lands in `120ms` (`ease-out`); drawer and dropdown reveals settle in `200ms`. Nothing loops or bounces.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Calm, direct, and operational. Write like an experienced support operations lead—clear outcomes, zero hype ("Resolve billing disputes in minutes" rather than "Reimagine customer synergy").
- **Capitalisation:** Sentence case for headings, form labels, and table headers; concise title case for primary navigation items and product roles.
- **Terminology:** Use "Complaint" or "Ticket" consistently (`Customer Portal` uses "Complaint" / "Support Request"; `Employee Workspace` and `Admin Command Center` use "Ticket" and "SLA").
- **Action labels:** Verb-first, outcome-specific (`Sign In`, `Create Account`, `Send Reset Link`, `Apply AI Resolution`, `Start Support Chat`).
- **Numbers & dates:** Always use `tabular-nums` for SLA countdowns, ticket IDs (`#SS-4821`), percentages, and timestamps.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
