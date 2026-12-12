"""조정대상지역 API (backend.md §3.6). TODO(M3): regulated_area 테이블 조회."""

from datetime import date
from typing import Annotated, Any

from fastapi import APIRouter, Query

from app.errors import NotImplementedYet

router = APIRouter(prefix="/regulated-areas", tags=["regulated-areas"])


@router.get("/regions", summary="시·도 / 시·군·구 목록")
def regions() -> list[dict[str, Any]]:
    raise NotImplementedYet("지역 목록")


@router.get("/check", summary="조정대상지역 여부 확인")
def check(
    sido: Annotated[str, Query(description="시·도")],
    sigungu: Annotated[str, Query(description="시·군·구")],
    on: Annotated[date | None, Query(alias="date", description="기준일(생략 시 오늘)")] = None,
) -> dict[str, Any]:
    raise NotImplementedYet("조정대상지역 조회")
