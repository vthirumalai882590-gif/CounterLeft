---
name: CounterSlot AI
description: Civic-trust multilingual web application for Tamil Nadu certificate document readiness and simulated e-Sevai centre availability.
colors:
  brand-deep: "#0b4f4a"
  brand-primary: "#0f6a62"
  brand-tint: "#e6f4f1"
  canvas-limestone: "#f6f4ee"
  surface-white: "#ffffff"
  surface-subtle: "#ece8de"
  border-hairline: "#dfdbd0"
  ink-primary: "#111827"
  ink-muted: "#475569"
  provenance-amber: "#b45309"
  blocker-crimson: "#b91c1c"
typography:
  display:
    fontFamily: "Bricolage Grotesque, Noto Sans Tamil, Noto Sans Devanagari, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Bricolage Grotesque, Noto Sans Tamil, Noto Sans Devanagari, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Public Sans, Noto Sans Tamil, Noto Sans Devanagari, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: "0em"
  label:
    fontFamily: "Public Sans, Noto Sans Tamil, Noto Sans Devanagari, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "0.02em"
rounded:
  sm: "6px"
  md: "8px"
  lg: "12px"
  xl: "16px"
spacing:
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.brand-deep}"
    textColor: "{colors.surface-white}"
    rounded: "{rounded.lg}"
    padding: "10px 18px"
  button-primary-hover:
    backgroundColor: "#09443f"
  card-surface:
    backgroundColor: "{colors.surface-white}"
    rounded: "{rounded.xl}"
    padding: "24px"
  input-field:
    backgroundColor: "{colors.canvas-limestone}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
---

# Design System: CounterSlot AI

## Overview

**Creative North Star: "The Civic Counter Passbook"**

CounterSlot AI uses a daylight civic-service design language tailored for high-comprehension public utility across English, Tamil, Hindi, and Tanglish. Surfaces pair warm limestone paper grounds with deep Tamil-civic forest teal structural anchors, avoiding decorative glassmorphism or SaaS template clutter so citizens can verify documents and counter availability under real-world urgency.

**Key Characteristics:**
- Daylight limestone ground (`#f6f4ee`) with clean white operational sheets (`#ffffff`) and `1px` hairline borders (`#dfdbd0`).
- Tabular numerals enforced on all queue wait times, distances, fees (`₹60`), and freshness timestamps.
- Strict semantic separation: `SIMULATED` and draft warnings use amber (`#b45309`), operational readiness uses deep forest teal (`#0b4f4a`), and blocking outages use crimson (`#b91c1c`).

## Colors

Restrained daylight civic palette anchored on deep forest teal with warm stone neutrals and strict state semantics.

### Primary
- **Deep Civic Teal** (`#0b4f4a`): Hero command band background, primary call-to-action buttons, active navigation underline, and confirmed `operational` status highlights.
- **Civic Teal Tint** (`#e6f4f1`): Selected document pills, active Easy View / Family-Assisted states, and confirmed readiness banners.

### Neutral
- **Limestone Paper** (`#f6f4ee`): Page canvas, input surfaces, and provenance metadata strips.
- **Elevated Sheet** (`#ffffff`): Primary workspace containers and sticky readiness rail.
- **Hairline Stone** (`#dfdbd0`): Consistent `1px` structural borders separating operational regions.
- **Slate Ink** (`#111827`) / **Muted Ink** (`#475569`): Primary and secondary typography maintaining high daylight contrast.

### Named Rules
**The Provenance Color Rule.** Amber is reserved strictly for `SIMULATED` labels, unverified `draft` rule-pack badges, and `unconfirmed` / caution states — never decorative accents.

## Typography

**Display Font:** Bricolage Grotesque (with Noto Sans Tamil, Noto Sans Devanagari)
**Body Font:** Public Sans (with Noto Sans Tamil, Noto Sans Devanagari)

**Character:** Purpose-built civic legibility pairing Public Sans's neutral administrative clarity with Bricolage Grotesque's confident, compact headings and complete Tamil/Devanagari script rendering.

### Hierarchy
- **Display** (`700`, `1.875rem`, `1.2`): Opening command band headline (`-0.02em` tracking).
- **Headline** (`700`, `1.25rem`, `1.3`): Page headings on Centres, Before You Leave, and Operator screens.
- **Body** (`400`, `0.875rem`, `1.55`): Checklists, centre details, and explanatory copy (constrained to `60ch–70ch` in prose).
- **Label** (`600`, `0.75rem`, `1.3`, `+0.02em`): Form field captions, provenance pills, and tabular metrics.

## Layout

Sticky two-tier civic header (`max-w-7xl`) housing brand mark, accessibility/locale utilities, and 4-tab navigation. Primary pages use asymmetric 12-column desktop splits (`8/4` sticky readiness rail on `/`, `6/6` map + tabbed inspector on `/centres`, `5/7` trip desk on `/recheck`), collapsing cleanly to single-column flow on mobile.

## Elevation & Depth

Surfaces are flat-by-default (`0 1px 2px rgba(17, 24, 39, 0.04)`) and differentiate hierarchy through `1px` borders (`#dfdbd0`) and warm tonal contrast between `#f6f4ee` and `#ffffff`.

## Shapes

Consistent `8px` (`rounded-lg`) controls and inputs, `12px` (`rounded-xl`) inner ledger blocks, `16px` (`rounded-2xl`) primary section containers, and pill badges (`9999px`) for status and `SIMULATED` markers.

## Components

### Buttons
- **Shape:** Gently rounded (`8px`) or container-matched (`12px` for full-width sidebar CTAs).
- **Primary:** Deep Civic Teal (`#0b4f4a`) background, crisp white label, `10px 18px` padding, shifting to `#09443f` on hover.
- **Secondary:** White surface with `1px` `#dfdbd0` or `#0b4f4a` border.

### Cards / Containers
- **Corner Style:** `16px` (`rounded-2xl`).
- **Background:** `#ffffff` with `#faf9f5` inner sections.
- **Border:** `1px solid #dfdbd0`.

### Inputs / Fields
- **Style:** `#f6f4ee` background, `1px solid #dfdbd0`, `8px` radius.
- **Focus:** Shifts to `#ffffff` surface with `2px` `#0f6a62` outline ring.

### Navigation
- Sticky white utility bar + `#faf9f5` horizontal tab bar with `8px` rounded active pill (`#e7f4f1` fill, `#0a4a44` ink, `1px` `#bce3da` ring).

## Do's and Don'ts

### Do:
- **Do** keep `SIMULATED`, rule-pack `draft` badges, and `status_source` + `age_minutes` visible wherever centre or checklist claims render.
- **Do** use `.tabular-nums` for all rupee charges, travel minutes, queue lengths, and distances.

### Don't:
- **Don't** place kickers or eyebrows above headings.
- **Don't** use one-sided `border-l-4` accent stripes or emoji glyphs in place of SVG icons.
