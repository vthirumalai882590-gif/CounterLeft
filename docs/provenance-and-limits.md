# Provenance and limits

## What this project is not

* Not an official Tamil Nadu e-Sevai, TNeGA or Revenue Department service.
* Not integrated with any government system. No live status feed, no official API, no scraping
  of government portals. **All centre data is SIMULATED and labelled as such.**
* Not legal advice. Rules are informational; the centre's decision is final.

## How every claim is labelled

| Claim | Label shown in UI |
|---|---|
| Centre operating status | source type + "last updated N min ago" + `SIMULATED` chip |
| Document requirement | rule pack version + citation drawer |
| Anything from the model | never shown as a requirement; only used to prefill editable fields |

Source types (M2): `operator_reported`, `citizen_reported`, `independently_verified`.
A `SIMULATED` marker is attached at the data level (`is_simulated`) and rendered everywhere the
row is displayed - there is no code path that shows a status without a timestamp and a source.

## Privacy

Collected: the enum values describing a circumstance (occupation band, income band, community
category, nativity claim, purpose, which document *types* you already hold), a locale, and an
anonymous session token.

Never collected, stored, logged or sent to any model: Aadhaar or any document number, OTPs,
passwords, phone numbers, names, addresses, uploaded documents. Free-text requests are scrubbed
before any model call and are **not persisted** (no text column exists in the schema).

The logger additionally drops fields whose names look like credentials or citizen input
(`key`, `token`, `secret`, `password`, `authorization`, `text`, `input`, `query`, `prompt`,
`body`) and scrubs credential-shaped substrings from messages.

## Disclaimers (shipped in all three locales)

* EN - Independent hackathon project. Not an official Tamil Nadu e-Sevai or TNeGA service.
  Centre data is simulated. Rules are informational; confirm at the centre.
* TA - இது ஒரு தனிப்பட்ட ஹேக்கத்தான் திட்டம். தமிழ்நாடு இ-சேவை அல்லது TNeGA-வின் அதிகாரப்பூர்வ
  சேவை அல்ல. மையத் தகவல்கள் உருவகப்படுத்தப்பட்டவை. விதிமுறைகள் தகவலுக்கு மட்டுமே; மையத்தில்
  உறுதிப்படுத்துங்கள்.
* Tanglish - Idhu oru independent hackathon project. TN e-Sevai illa TNeGA official service
  illa. Centre data ellam simulated. Rules information-ku mattum; centre-la confirm pannunga.
