import { useEffect } from 'react';

/** Calls handler when the user clicks outside `ref` or presses Escape. */
export function useDismiss(ref, active, handler) {
  useEffect(() => {
    if (!active) return undefined;
    const onPointer = (event) => ref.current && !ref.current.contains(event.target) && handler();
    const onKey = (event) => event.key === 'Escape' && handler();
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [ref, active, handler]);
}
