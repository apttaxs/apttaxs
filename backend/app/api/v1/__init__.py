"""API v1 라우터 묶음 (backend.md §3.1). main.py에서 /api/v1 접두어로 등록합니다."""

from fastapi import APIRouter

from app.api.v1 import calculations, health, regulated_areas, tax_rules

router = APIRouter()
router.include_router(health.router)
router.include_router(calculations.router)
router.include_router(tax_rules.router)
router.include_router(regulated_areas.router)
