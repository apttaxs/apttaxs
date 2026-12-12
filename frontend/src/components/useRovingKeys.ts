import { useRef, type KeyboardEvent } from 'react';

/** 라디오 그룹 화살표 키 이동(roving tabindex) */
export function useRovingKeys<T>(options: T[], value: T, onChange: (v: T) => void) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const delta = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    const next = (index + delta + options.length) % options.length;
    onChange(options[next]);
    refs.current[next]?.focus();
  };
  const tabIndex = (opt: T) => (opt === value || (!options.includes(value) && opt === options[0]) ? 0 : -1);
  return { refs, onKeyDown, tabIndex };
}
