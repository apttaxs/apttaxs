import { Building2, FileText, Home, KeyRound, Trees } from 'lucide-react';
import { forwardRef } from 'react';
import { Controller, useFormContext } from 'react-hook-form';

import type { AcquisitionCause, AssetType } from '../../../api/types';
import { Checkbox } from '../../../components/Checkbox';
import { Field } from '../../../components/Field';
import { RadioCardGroup, type RadioCardOption } from '../../../components/RadioCard';
import { SegmentedControl } from '../../../components/SegmentedControl';
import { Toggle } from '../../../components/Toggle';
import { Tooltip } from '../../../components/Tooltip';
import { ACQUISITION_CAUSES, LABELS } from '../../../lib/labels';
import type { CalcFormValues } from '../schema';
import { Notice, Section } from '../Section';

const ASSET_OPTIONS: RadioCardOption<AssetType>[] = [
  { value: 'HOUSE', label: '주택', description: '아파트·빌라·단독주택', icon: <Home className="h-5 w-5" /> },
  { value: 'OCCUPANCY_RIGHT', label: '조합원입주권', description: '재건축·재개발 조합원', icon: <KeyRound className="h-5 w-5" /> },
  { value: 'PRESALE_RIGHT', label: '분양권', description: '아파트 분양 당첨 권리', icon: <FileText className="h-5 w-5" /> },
  { value: 'LAND', label: '토지', description: '대지·농지·임야 등', icon: <Trees className="h-5 w-5" /> },
  { value: 'BUILDING', label: '건물', description: '상가·오피스텔 등 주택 외', icon: <Building2 className="h-5 w-5" /> },
];

const CAUSE_OPTIONS = ACQUISITION_CAUSES.map((v) => ({ value: v, label: LABELS.AcquisitionCause[v] }));

/** ① 자산 정보 (front.md §3.1) */
export const AssetStep = forwardRef<HTMLHeadingElement, { index: number }>(function AssetStep({ index }, ref) {
  const { control, watch } = useFormContext<CalcFormValues>();
  const assetType = watch('asset_type');
  const unregistered = watch('is_unregistered');

  return (
    <Section ref={ref} index={index} id="section-asset" title="자산 정보" description="어떤 부동산을 어떻게 취득했는지 선택하세요.">
      <Field id="asset_type" label="자산 종류" asGroup>
        <Controller
          control={control}
          name="asset_type"
          render={({ field }) => (
            <RadioCardGroup labelledBy="asset_type-label" options={ASSET_OPTIONS} value={field.value} onChange={field.onChange} />
          )}
        />
      </Field>

      <Field id="acquisition_cause" label="취득 원인" asGroup>
        <Controller
          control={control}
          name="acquisition_cause"
          render={({ field }) => (
            <SegmentedControl<AcquisitionCause> labelledBy="acquisition_cause-label" options={CAUSE_OPTIONS} value={field.value} onChange={field.onChange} />
          )}
        />
      </Field>

      {assetType === 'LAND' && (
        <Controller
          control={control}
          name="is_non_business_land"
          render={({ field }) => (
            <Toggle
              id="is_non_business_land"
              checked={field.value}
              onChange={field.onChange}
              label="비사업용 토지"
              description="기본세율에 10%p가 더해집니다."
              trailing={
                <Tooltip label="비사업용 토지 도움말">
                  농지를 직접 경작하지 않거나, 나대지·임야 등을 사업에 쓰지 않고 보유한 토지입니다. 보유기간 중 사업용으로 쓴 기간 비율 등으로 판정하며,
                  해당 여부가 애매하면 세무 전문가와 확인하세요.
                </Tooltip>
              }
            />
          )}
        />
      )}

      <div className="space-y-3">
        <Controller
          control={control}
          name="is_unregistered"
          render={({ field }) => (
            <Checkbox id="is_unregistered" checked={field.value} onChange={field.onChange}>
              미등기 상태로 양도
            </Checkbox>
          )}
        />
        {unregistered && <Notice tone="danger">미등기 양도는 70% 세율이 적용되고, 장기보유특별공제와 기본공제를 받을 수 없습니다.</Notice>}
      </div>
    </Section>
  );
});
