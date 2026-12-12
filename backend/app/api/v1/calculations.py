"""계산·이력 API (backend.md §3.1~§3.4). TODO(M3): calculation_service 연결."""

from typing import Annotated

from fastapi import APIRouter, Query, status

from app.errors import NotImplementedYet
from app.schemas.calculation import (
    CalculationDetail,
    CalculationPage,
    CalculationPatch,
    CalculationRequest,
    CalculationResult,
    SaveCalculationRequest,
)
from app.schemas.enums import AssetType

router = APIRouter(prefix="/calculations", tags=["calculations"])


@router.post("/preview", response_model=CalculationResult, summary="계산만 하고 저장하지 않음")
def preview(body: CalculationRequest) -> CalculationResult:
    raise NotImplementedYet("계산 미리보기")


@router.post(
    "", response_model=CalculationResult, status_code=status.HTTP_201_CREATED, summary="계산하고 이력에 저장"
)
def create(body: SaveCalculationRequest) -> CalculationResult:
    raise NotImplementedYet("계산 저장")


@router.get("", response_model=CalculationPage, summary="이력 목록")
def list_calculations(
    page: Annotated[int, Query(ge=1, description="페이지(1부터)")] = 1,
    size: Annotated[int, Query(ge=1, le=100, description="페이지 크기")] = 20,
    asset_type: Annotated[AssetType | None, Query(description="자산 종류 필터")] = None,
    q: Annotated[str | None, Query(description="제목 검색")] = None,
) -> CalculationPage:
    raise NotImplementedYet("이력 목록")


@router.get("/{calculation_id}", response_model=CalculationDetail, summary="이력 상세")
def get_calculation(calculation_id: int) -> CalculationDetail:
    raise NotImplementedYet("이력 상세")


@router.patch("/{calculation_id}", response_model=CalculationDetail, summary="제목·메모 수정")
def update_calculation(calculation_id: int, body: CalculationPatch) -> CalculationDetail:
    raise NotImplementedYet("이력 수정")


@router.delete("/{calculation_id}", status_code=status.HTTP_204_NO_CONTENT, summary="이력 삭제")
def delete_calculation(calculation_id: int) -> None:
    raise NotImplementedYet("이력 삭제")
