from types import SimpleNamespace

from app.llm.adaption_client import extract_profile_via_adaption
from app.llm.lexicon import extract_with_lexicon
from app.llm.scrub import scrub_citizen_text
from app.llm.service import run_intake_extraction
from app.rules.loader import load_repository


class _FakeResponses:
    def __init__(self, output_text: str):
        self._output_text = output_text
        self.calls: list[dict] = []

    def create(self, **kwargs):
        self.calls.append(kwargs)
        return SimpleNamespace(output_text=self._output_text)


class _FakeAdaption:
    def __init__(self, output_text: str):
        self.responses = _FakeResponses(output_text)


class _FakeChatCompletions:
    def __init__(self, content: str):
        self._content = content
        self.calls: list[dict] = []

    def create(self, **kwargs):
        self.calls.append(kwargs)
        return SimpleNamespace(
            choices=[SimpleNamespace(message=SimpleNamespace(content=self._content))]
        )


class _FakeAdaptionChat:
    def __init__(self, content: str):
        self.chat = SimpleNamespace(completions=_FakeChatCompletions(content))


def test_pii_scrubber_strips_aadhaar_phone_otp_pan():
    raw = "Enakku income certificate venum aadhaar 1234 5678 9012 phone 9876543210 otp 456789 PAN ABCDE1234F"
    scrubbed, detected = scrub_citizen_text(raw)
    assert detected is True
    assert "1234 5678 9012" not in scrubbed
    assert "9876543210" not in scrubbed
    assert "456789" not in scrubbed
    assert "ABCDE1234F" not in scrubbed


def test_lexicon_extracts_tanglish_tamil_hindi():
    certs, profile, lang = extract_with_lexicon(
        "enakku income certificate venum, daily wage worker, income rendayiram, ration card irukku"
    )
    assert lang == "tanglish"
    assert [c.value for c in certs] == ["income"]
    assert profile.occupation.value == "daily_wage"
    assert profile.income_band.value == "below_1l"
    assert "ration_card" in profile.documents_held

    certs_hi, prof_hi, lang_hi = extract_with_lexicon("मुझे आय प्रमाणपत्र चाहिए मैं छात्र हूँ")
    assert lang_hi == "hi"
    assert [c.value for c in certs_hi] == ["income"]
    assert prof_hi.occupation.value == "student"

    certs_ta, prof_ta, lang_ta = extract_with_lexicon("எனக்கு சாதி சான்றிதழ் வேண்டும்")
    assert lang_ta == "ta"
    assert [c.value for c in certs_ta] == ["community"]


def test_adaption_adapter_drops_invented_fields_and_uses_store_false():
    fake = _FakeAdaption(
        """<think>reasoning</think>
        ```json
        {
          "certificate_types": ["income", "fake_cert"],
          "applicant_type": "self",
          "occupation": "daily_wage",
          "income_band": "invented_band",
          "documents_held": ["ration_card", "magic_passport"],
          "detected_language": "tanglish",
          "plain_summary": "Got it, prefilled your income details."
        }
        ```"""
    )
    repo = load_repository()
    outcome = extract_profile_via_adaption(
        scrubbed_text="enakku income venum",
        target_locale="tanglish",
        catalog=repo.catalog,
        client_override=fake,
    )
    assert fake.responses.calls[0]["store"] is False
    assert [c.value for c in outcome.certificate_types] == ["income"]
    assert outcome.profile.occupation.value == "daily_wage"
    assert outcome.profile.income_band is None
    assert outcome.profile.documents_held == ("ration_card",)

    chat_fake = _FakeAdaptionChat(
        '{"certificate_types":["community"],"occupation":"student","detected_language":"ta","plain_summary":"OK"}'
    )
    chat_outcome = extract_profile_via_adaption(
        scrubbed_text="saathi certificate student",
        target_locale="ta",
        catalog=repo.catalog,
        client_override=chat_fake,
    )
    assert chat_fake.chat.completions.calls[0]["store"] is False
    assert chat_fake.chat.completions.calls[0]["reasoning_effort"] == "none"
    assert [c.value for c in chat_outcome.certificate_types] == ["community"]


def test_intake_endpoint_falls_back_gracefully_without_key(client, monkeypatch):
    monkeypatch.delenv("ADAPTION_API_KEY", raising=False)
    from app.core.config import get_settings

    get_settings.cache_clear()
    resp = client.post(
        "/api/v1/intake/extract",
        json={
            "text": "enakku income certificate venum, daily wage, 1234 5678 9012",
            "locale": "tanglish",
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["ai_generates_requirements"] is False
    assert body["pii_scrubbed"] is True
    assert body["profile"]["occupation"] == "daily_wage"
    assert body["provider"] in ("lexicon_fallback", "adaption")
