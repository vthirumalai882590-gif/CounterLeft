# CounterSlot AI

Hackathon web application helping citizens in Tamil Nadu understand **which documents apply to their
circumstances** for Income (`REV-103`), Community (`REV-101`), and Nativity (`REV-102`) certificates,
evaluate online application feasibility, discover participating e-Sevai centres with status
provenance, communicate safely before visiting, and verify readiness with **Before You Leave**.

> **Independent project.** Not an official Tamil Nadu e-Sevai or TNeGA service.
> All centre data in this repository is **SIMULATED**. Rules are draft/informational and must be
> confirmed at the centre.

## Status

| Milestone | Scope | State |
|---|---|---|
| **M0** | Project foundation: docs, FastAPI skeleton, React shell, health endpoint | **done** |
| **M1** | Deterministic Kleene tri-state rules engine + versioned YAML packs + citations + online feasibility | **done** |
| **M2** | SQLite ORM schema + SIMULATED Tamil Nadu centres seed + status/freshness resolver | **done** |
| **M3** | REST APIs: checklists, feasibility, sessions, centres, recommendations, recheck, WhatsApp/enquiries, feedback | **done** |
| **M4** | Multilingual React web UI (English, தமிழ், हिन्दी, Tanglish) + interactive map + voice input/readout | **done** |
| **M5** | Adaption Responses API intake & plain-language guide (`ADAPTION_API_KEY`) + PII scrubbing + lexicon fallback | **done** |
| **M6** | Before You Leave recheck engine, shared portal outage handling, hybrid queue & application tracker | **done** |
| **M7** | Operator dashboard (`/operator`) + controlled demo disruption/recovery scenarios | **done** |
| **M8** | Automated backend & frontend test suites + production Vite bundle build | **done** |

## Stack

React 19 + TypeScript + Vite + Tailwind CSS v4 · FastAPI + Pydantic v2 · SQLAlchemy 2 + SQLite ·
Adaption Responses API (`ADAPTION_API_KEY`)

## Setup (Windows, from `D:\Counter`)

```bat
.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
.venv\Scripts\python.exe -m pip install -r backend\requirements-dev.txt
cd frontend && npm install && cd ..
```

## Run

```bat
REM terminal 1 - API
cd /d D:\Counter\backend
..\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000

REM terminal 2 - web
cd /d D:\Counter\frontend
npm run dev
```

* Web app: http://localhost:5173 (proxies `/api` to `127.0.0.1:8000`)
* API docs: http://127.0.0.1:8000/docs
* Health: http://127.0.0.1:8000/api/v1/meta/health

## Test & Validate

```bat
cd /d D:\Counter\backend && ..\.venv\Scripts\python.exe -m scripts.validate_rules
cd /d D:\Counter\backend && ..\.venv\Scripts\python.exe -m pytest app/tests -q
cd /d D:\Counter\frontend && npm test
cd /d D:\Counter\frontend && npm run build
```

## Guardrails (non-negotiable)

1. AI never generates document requirements. Adaption AI only fills a closed-vocabulary profile
   and summarizes already-computed outputs; a deterministic rule engine decides what documents apply.
2. Every requirement cites a source in `rulesets/sources.yaml` and belongs to a versioned rule pack.
3. All centre and portal data is labelled `SIMULATED` with source and age provenance.
4. No identity document numbers, OTPs, passwords, or phone numbers are collected, stored, or logged.

See [docs/provenance-and-limits.md](docs/provenance-and-limits.md).
