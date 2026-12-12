import type { AcquisitionCause, AssetType, ExemptionType, RateType } from '../api/types';

/** Enum 한글 라벨 (backend.md §2). 화면 표시용 매핑은 프론트엔드에서만 관리합니다. */
export const LABELS = {
  AssetType: {
    HOUSE: '주택',
    OCCUPANCY_RIGHT: '조합원입주권',
    PRESALE_RIGHT: '분양권',
    LAND: '토지',
    BUILDING: '건물',
  } satisfies Record<AssetType, string>,
  AcquisitionCause: {
    PURCHASE: '매매',
    NEW_BUILD: '신축·분양',
    INHERITANCE: '상속',
    GIFT: '증여',
  } satisfies Record<AcquisitionCause, string>,
  ExemptionType: {
    NONE: '해당 없음',
    ONE_HOUSE_FULL: '1세대1주택 전액 비과세',
    ONE_HOUSE_HIGH_PRICE: '1세대1주택 고가주택(12억 초과분 과세)',
  } satisfies Record<ExemptionType, string>,
  RateType: {
    PROGRESSIVE: '기본세율',
    PROGRESSIVE_SURCHARGE: '기본세율 + 중과',
    SHORT_TERM: '단기보유 세율',
    UNREGISTERED: '미등기 세율',
  } satisfies Record<RateType, string>,
} as const;

type LabelMap = typeof LABELS;

export function labelOf<K extends keyof LabelMap>(kind: K, value: keyof LabelMap[K] | null | undefined): string {
  if (value == null) return '-';
  return (LABELS[kind] as Record<string, string>)[value as string] ?? String(value);
}

export const ASSET_TYPES = Object.keys(LABELS.AssetType) as AssetType[];
export const ACQUISITION_CAUSES = Object.keys(LABELS.AcquisitionCause) as AcquisitionCause[];
