import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, qs } from './client';
import type {
  CalculationDetail,
  CalculationListParams,
  CalculationPage,
  CalculationPatch,
  CalculationRequest,
  CalculationResult,
  Region,
  RegulatedCheckParams,
  RegulatedCheckResult,
  SaveCalculationRequest,
  TaxRulesResponse,
} from './types';

/** 쿼리·뮤테이션 훅 (front.md §8.2) */

const CALCS = ['calculations'] as const;

export function usePreviewCalculation() {
  return useMutation({
    mutationFn: (input: CalculationRequest) => api.post<CalculationResult>('/calculations/preview', input),
  });
}

export function useSaveCalculation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: SaveCalculationRequest) => api.post<CalculationResult>('/calculations', body),
    onSuccess: () => qc.invalidateQueries({ queryKey: CALCS }),
  });
}

export function useCalculations(params: CalculationListParams) {
  return useQuery({
    queryKey: [...CALCS, params],
    queryFn: () => api.get<CalculationPage>(`/calculations${qs({ ...params })}`),
    placeholderData: keepPreviousData,
  });
}

export function useCalculation(id: number) {
  return useQuery({
    queryKey: [...CALCS, id],
    queryFn: () => api.get<CalculationDetail>(`/calculations/${id}`),
    enabled: Number.isFinite(id),
    retry: false,
  });
}

export function useUpdateCalculation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: CalculationPatch }) =>
      api.patch<CalculationDetail>(`/calculations/${id}`, patch),
    onSuccess: () => qc.invalidateQueries({ queryKey: CALCS }),
  });
}

export function useDeleteCalculation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.delete(`/calculations/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: CALCS }),
  });
}

export function useTaxRules(date: string) {
  return useQuery({
    queryKey: ['tax-rules', date],
    queryFn: () => api.get<TaxRulesResponse>(`/tax-rules/current${qs({ date })}`),
    staleTime: 60 * 60 * 1000,
    retry: false,
  });
}

export function useRegions() {
  return useQuery({
    queryKey: ['regions'],
    queryFn: () => api.get<Region[]>('/regulated-areas/regions'),
    staleTime: Infinity,
  });
}

export function useRegulatedCheck(params: Partial<RegulatedCheckParams>) {
  const ready = Boolean(params.sido && params.sigungu && params.date);
  return useQuery({
    queryKey: ['regulated-check', params],
    queryFn: () => api.get<RegulatedCheckResult>(`/regulated-areas/check${qs({ ...params })}`),
    enabled: ready,
    staleTime: Infinity,
    retry: false,
  });
}
