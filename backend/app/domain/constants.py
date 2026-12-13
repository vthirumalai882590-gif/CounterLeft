"""Domain constants that encode the project's guardrails.

These are booleans and strings rather than prose so they can be asserted in tests and
returned by /meta/health: the guarantees are checkable, not aspirational.
"""

from __future__ import annotations

AI_GENERATES_REQUIREMENTS = False      # the LLM only fills a closed-vocabulary profile
GOVERNMENT_INTEGRATION = False         # no government system is called anywhere
STORES_IDENTITY_DOCUMENTS = False      # no document numbers, OTPs or passwords
ALL_CENTRE_DATA_SIMULATED = True       # M2 seed data is labelled, not real

DATA_PROVENANCE_SIMULATED = "simulated"

SOURCE_OPERATOR_REPORTED = "operator_reported"
SOURCE_CITIZEN_REPORTED = "citizen_reported"
SOURCE_INDEPENDENTLY_VERIFIED = "independently_verified"
SOURCE_TYPES = (
    SOURCE_OPERATOR_REPORTED,
    SOURCE_CITIZEN_REPORTED,
    SOURCE_INDEPENDENTLY_VERIFIED,
)

SIMULATED_LABEL = {
    "en": "SIMULATED",
    "ta": "உருவகப்படுத்தப்பட்டது",
    "tanglish": "SIMULATED",
}

DISCLAIMER = {
    "en": (
        "Independent hackathon project. Not an official Tamil Nadu e-Sevai or TNeGA "
        "service. Centre data is simulated. Rules are informational; confirm at the centre."
    ),
    "ta": (
        "இது ஒரு தனிப்பட்ட ஹேக்கத்தான் திட்டம். தமிழ்நாடு இ-சேவை அல்லது TNeGA-வின் "
        "அதிகாரப்பூர்வ சேவை அல்ல. மையத் தகவல்கள் உருவகப்படுத்தப்பட்டவை. விதிமுறைகள் "
        "தகவலுக்கு மட்டுமே; மையத்தில் உறுதிப்படுத்துங்கள்."
    ),
    "tanglish": (
        "Idhu oru independent hackathon project. TN e-Sevai illa TNeGA official service "
        "illa. Centre data ellam simulated. Rules information-ku mattum; centre-la "
        "confirm pannunga."
    ),
}
