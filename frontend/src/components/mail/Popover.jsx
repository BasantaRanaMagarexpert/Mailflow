import { useRef } from 'react';
import { useDismiss } from '../../hooks/useClickOutside.js';

/** A small floating panel that closes on outside click or Escape. Place inside a position:relative wrapper. */
export function Popover({ open, onClose, className = '', children, label }) {
  const ref = useRef(null);
  useDismiss(ref, open, onClose);
  if (!open) return null;
  return (
    <div ref={ref} className={`popover ${className}`} role="dialog" aria-label={label}>
      {children}
    </div>
  );
}
