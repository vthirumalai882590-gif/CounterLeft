# Architecture

## The trust boundary

    citizen text (ta / tanglish / en)
        -> [LLM: Adaption Responses API]  ->  Profile (closed enums only; NO documents)
        -> [deterministic rules engine]   ->  Checklist (document ids + citations)
        -> [provenance/freshness layer]   ->  centre status, alternatives, recheck diff

The LLM is upstream of the decision and cannot emit a requirement. A document can appear in
output only if a human-verified rule in a versioned rule pack names a document id that exists
in the catalog. The app must work with the LLM disabled (lexicon fallback).

## Layers

| Layer | Path | Responsibility |
|---|---|---|
| API | `backend/app/api/v1` | HTTP contracts, problem+json errors |
| Services | `backend/app/services` | orchestration; no rule logic |
| Domain | `backend/app/domain` | pure types, constants, (M1) conditions/scoring |
| Rules | `backend/app/rulesets` | versioned YAML packs + sources + REVIEW.md (M1) |
| LLM | `backend/app/llm` | Adaption adapter, scrub, guards, lexicon (M5) |
| DB | `backend/app/db` | SQLAlchemy 2 models, SQLite (M2) |
| Web | `frontend/src` | routes, features, i18n, provenance UI |

## Implemented at M0

* `GET /api/v1/meta/health` - liveness plus a configuration/provenance disclosure block.
* Settings with `SecretStr` credentials, an IST clock, a redacting logger, token helpers.
* SQLAlchemy 2 engine/session plumbing with a working-directory-independent SQLite path.
  No ORM models and no schema yet.
* React shell with three locales and a persistent provenance banner.

## Not implemented at M0

Rules engine, rule packs, database tables, centre data, checklists, recommendations, recheck,
WhatsApp, operator auth. `/meta/health` reports these as `not_initialised` and
`rulesets_loaded: 0` rather than pretending.

## Health contract

```json
{
  "status": "ok",
  "service": "counterslot-api",
  "version": "0.1.0",
  "environment": "local",
  "checked_at": "2026-12-13T18:42:11+05:30",
  "timezone": "Asia/Kolkata",
  "checks": {
    "llm_configured": true,
    "llm_model": "qwen3.5-397b",
    "operator_auth_configured": true,
    "database": "not_initialised",
    "rules_engine": "not_initialised",
    "rulesets_loaded": 0
  },
  "disclosures": {
    "simulated_data": true,
    "government_integration": false,
    "ai_generates_requirements": false,
    "stores_identity_documents": false
  }
}
```

`llm_configured` is a boolean derived from key presence. The key value never leaves
`Settings`, is never serialised by `public_summary()` and is never logged.

## Path independence

`app/core/config.py` derives `PROJECT_ROOT` from `__file__`, so the default SQLite URL is an
absolute path (`<repo>\data\counterslot.db`). A relative `DATABASE_URL` from `.env` is resolved
against `PROJECT_ROOT` in `app/db/session.py`. Starting uvicorn from `backend/` or from the repo
root therefore uses the same database file.
