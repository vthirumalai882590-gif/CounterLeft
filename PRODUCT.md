# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Tamil Nadu citizens** (especially daily-wage workers, students, senior citizens, rural residents, and people with limited digital literacy) applying for Income (`REV-103`), Community (`REV-101`), and Nativity (`REV-102`) certificates via online e-Sevai or participating physical e-Sevai centres.
- **Family members / assisted helpers** preparing checklists on behalf of relatives with explicit consent.
- **Participating e-Sevai centre operators** managing counter availability, equipment readiness, walk-in/appointment queue split, advance citizen enquiries, and disruption updates.

## Product Purpose

CounterSlot AI helps citizens answer two questions before leaving home:
1. **What documents apply to my exact circumstances, and can I apply online?**
2. **Is a nearby participating e-Sevai centre currently open, in-jurisdiction, and likely to serve me without wasted travel?**

## Positioning

- **Strict AI / Rules separation:** Adaption AI (`ADAPTION_API_KEY`) is restricted strictly to multilingual natural-language intake (Tamil, English, Hindi, Tanglish) into a closed-vocabulary profile and plain-language procedural explanations. It never generates document requirements.
- **Deterministic, cited rules:** Every checklist requirement comes from versioned, inspectable YAML rule packs evaluated with Kleene three-valued logic (`TRUE`, `FALSE`, `UNKNOWN`), citing public Tamil Nadu e-Sevai / e-District sources. Unanswered questions surface as clarifications rather than guessed mandatory items.
- **Provenance-first centre status & Before You Leave:** Every simulated centre status displays its source (`operator_reported`, `citizen_reported`, `independently_verified`), age in minutes, freshness classification, and `SIMULATED` badge. Shared TN e-Sevai portal outages suppress pointless centre-to-centre redirection.

## Operating Context

- Multilingual support across English (`en`), Tamil (`ta`), Hindi (`hi`), and Tanglish (`tanglish`), plus Web Speech voice input/readout and an Easy View accessibility toggle.
- Hybrid queue support (appointments + walk-in capacity allocation), fee transparency comparing official ₹60 charge vs quoted charges, structured PII-free WhatsApp pre-visit messages, and anonymous application reference tracking (`CS-2026-XXXX`).

## Capabilities and Constraints

- Independent hackathon prototype: **no official Tamil Nadu e-Sevai or TNeGA integration**.
- All centre, queue, portal, and operator data is **SIMULATED** and labelled `SIMULATED`.
- Current rule packs (`2026.1`) carry `status: draft` until signed by a human reviewer in `rulesets/reviews.yaml`.
- **Zero PII storage:** no Aadhaar/ID numbers, OTPs, passwords, phone numbers, names, or uploaded identity documents are collected, persisted, or logged. Citizen free-text intake is scrubbed before any LLM call and is never saved to SQLite.

## Accessibility & Inclusion

- High-contrast daylight civic readability (`>= 4.5:1`), `Easy View` enlarged touch/type mode, Tamil/Hindi/English font rendering, keyboard-navigable controls, and optional browser speech input/read-aloud.
