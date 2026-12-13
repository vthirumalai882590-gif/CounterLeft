# Authoring rule packs

> **M0 contains zero rule packs.** This document defines the contract M1 must satisfy.

## Non-negotiables

1. A rule may only reference a document id that exists in the canonical `documents` catalog.
2. Every rule must cite at least one id from `sources.yaml` (title, publisher, URL, section,
   retrieved date). A rule without a citation fails validation.
3. A pack is `status: verified` only when a named human reviewer signed `REVIEW.md`.
   Never invent a reviewer, never auto-fill `verified_by`, never use a placeholder name.
4. The LLM never writes, edits or proposes rule content. Rules are authored and reviewed by
   people, committed to git, and reviewed in diffs.
5. Conditions are tri-state: `true`, `false`, **`unknown`**. `unknown` must produce a question
   for the citizen, never a guessed requirement.

## Pack shape (target)

```yaml
certificate_type: income
version: "2026.1"
status: draft            # draft -> verified only after human review
verified_by: null        # filled by the reviewer, never by a tool
sources: [tn_esevai_income_guide_2024]
rules:
  - code: inc_salaried_private
    when: { field: occupation, in: [salaried_private] }
    requires:
      - { document: salary_slip, level: mandatory, frequency: last_3_months }
      - { group: address_proof, level: alternative, any_of: [ration_card, voter_id] }
```

## Validation gate (M1)

* every `document` id exists in the catalog
* every rule has at least one source; every source id resolves
* no mandatory requirement without a citation path
* `status: verified` implies `verified_by` is set and a `REVIEW.md` row exists
* checksum of the pack is stored and returned in every checklist response

## Review checklist for a human reviewer

- [ ] each requirement traced to a specific source section
- [ ] alternative groups are genuinely interchangeable
- [ ] conditional branches cover income bands / community categories / nativity claims
- [ ] wording avoids "must" where the source says "may"
- [ ] no PII is requested (document *names*, never numbers)
