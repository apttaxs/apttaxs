"""세율 안내 API (backend.md §3.5). TODO(M3): repositories에서 규칙 세트 조회."""

from datetime import date
from typing import Annotated, Any

from fastapi import APIRouter, Query

from app.errors import NotImplementedYet

router = APIRouter(prefix="/tax-rules", tags=["tax-rules"])


@router.get("", summary="규칙 세트 목록")
def list_rule_sets() -> list[dict[str, Any]]:
    raise NotImplementedYet("규칙 세트 목록")


@router.get("/current", summary="해당 날짜에 적용되는 세율·공제율")
def current_rules(
    on: Annotated[date | None, Query(alias="date", description="기준일(생략 시 오늘)")] = None,
) -> dict[str, Any]:
    raise NotImplementedYet("세율 안내")
