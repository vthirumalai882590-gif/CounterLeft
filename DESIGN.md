---
name: CounterSlot AI
description: Accessible, emerald-and-white civic platform for Tamil Nadu certificate document readiness and simulated e-Sevai counter availability.
colors:
  brand-primary: "#047857"
  brand-hover: "#065f46"
  brand-deep: "#064e3b"
  brand-accent: "#059669"
  brand-tint: "#ecfdf5"
  canvas-neutral: "#f8fafc"
  surface-white: "#ffffff"
  surface-subtle: "#f1f5f9"
  border-hairline: "#e2e8f0"
  ink-primary: "#0f172a"
  ink-muted: "#475569"
  provenance-amber: "#b45309"
  blocker-crimson: "#b91c1c"
typography:
  display:
    fontFamily: "Inter, Noto Sans Tamil, Noto Sans Devanagari, sans-serif"
    fontSize: "2rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Inter, Noto Sans Tamil, Noto Sans Devanagari, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Inter, Noto Sans Tamil, Noto Sans Devanagari, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: "0em"
  label:
    fontFamily: "Inter, Noto Sans Tamil, Noto Sans Devanagari, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "0em"
rounded:
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
spacing:
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.brand-primary}"
    textColor: "{colors.surface-white}"
    rounded: "{rounded.md}"
    padding: "12px 20px"
  button-primary-hover:
    backgroundColor: "{colors.brand-hover}"
  card-surface:
    backgroundColor: "{colors.surface-white}"
    rounded: "{rounded.lg}"
    padding: "24px"
  input-field:
    backgroundColor: "{colors.canvas-neutral}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.md}"
    padding: "10px 14px"
---

# Design System: CounterSlot AI

## Overview

**Creative North Star: "Guided Civic Readiness Passbook"**

CounterSlot AI uses a high-clarity emerald-green and clean neutral white design system crafted for Tamil Nadu citizens (English, Tamil, Hindi, Tanglish), elders using Easy View, and family helpers. A four-step guided workflow (`Service Selection` -> `Document Preparation` -> `Centre Selection` -> `Before You Leave`) replaces technical walls of text with scannable choices, accessible `48–56px` touch targets, `16–18px` readable body text, and unambiguous safety disclosures.

## Colors

### Primary
- **Emerald Primary** (`#047857`): Primary actions, selected service cards, active workflow step, confirmed operational indicators (`>= 5.4:1` contrast with white text).
- **Emerald Tint** (`#ecfdf5`): Selected item surfaces, satisfied checklist rows, Easy View pictorial guides.

### Neutral
- **Soft Neutral Canvas** (`#f8fafc`) & **Subtle Slate** (`#f1f5f9`): Calm daylight page grounds and inset cards.
- **Pure White Sheet** (`#ffffff`) with **1px Slate Border** (`#e2e8f0`): Primary containers with subtle depth (`0 2px 8px rgba(15, 23, 42, 0.04)`).
- **High-Contrast Mode**: Darkens borders and deepens primary emerald (`#064e3b`) for bright outdoor readability.

### Provenance & Decision Semantics
- Amber (`#b45309`) identifies `SIMULATED DEMO`, unverified draft guidelines, and outdated/unconfirmed counters.
- Crimson (`#b91c1c`) identifies unavailable counters, outside-jurisdiction notices, portal outages, and overcharging flags.

## Typography

**Font Stack:** Inter, Noto Sans Tamil, Noto Sans Devanagari, sans-serif.
**Base Size:** `16px` (`18px`+ in Easy View), with tabular numerals (`.tabular-nums`) for all wait times, departure windows, fees (`₹60`), and distances.

## Accessibility & Responsiveness

- Touch-friendly controls (`48–56px` height), skip-to-content navigation, keyboard focus rings, color + icon status pairs, reduced-motion compliance, and sticky mobile bottom navigation below `md`.
