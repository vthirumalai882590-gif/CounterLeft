from fastapi import APIRouter

from app.api.v1 import (
    centres,
    checklists,
    feedback,
    intake,
    meta,
    operator,
    recheck,
    rulesets,
    sessions,
    whatsapp,
)

api_router = APIRouter()
api_router.include_router(meta.router)
api_router.include_router(rulesets.router)
api_router.include_router(checklists.router)
api_router.include_router(intake.router)
api_router.include_router(sessions.router)
api_router.include_router(centres.router)
api_router.include_router(recheck.router)
api_router.include_router(whatsapp.router)
api_router.include_router(feedback.router)
api_router.include_router(operator.router)
