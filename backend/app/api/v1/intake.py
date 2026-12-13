"""Intake & explanation endpoints backed by Adaption Responses API + lexicon fallback."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel, ConfigDict, Field

from app.llm.service import run_checklist_explanation, run_intake_extraction

router = APIRouter(prefix="/intake", tags=["intake"])


class IntakeExtractRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: str = Field(min_length=2, max_length=1000)
    locale: Literal["en", "ta", "hi", "tanglish"] = "en"


class ExplainChecklistRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    locale: Literal["en", "ta", "hi", "tanglish"] = "en"
    results: list[dict] = Field(default_factory=list)


@router.post("/extract", summary="Extract closed-vocabulary profile from citizen text (Tamil/EN/HI/Tanglish)")
def extract_intake(request: IntakeExtractRequest) -> dict:
    return run_intake_extraction(raw_text=request.text, locale=request.locale)


@router.post("/explain", summary="Explain an already-evaluated deterministic checklist in plain language")
def explain_checklist(request: ExplainChecklistRequest) -> dict:
    return run_checklist_explanation(locale=request.locale, results=request.results)
