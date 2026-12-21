export function LogoMark({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="logo-mark">
      <rect width="32" height="32" rx="8" fill="currentColor" />
      <rect x="7" y="9" width="18" height="14" rx="2.5" fill="none" stroke="#fff" strokeWidth="2.2" />
      <path d="M7 11.5 16 18l9-6.5" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ size = 32, light = false }) {
  return (
    <span className={`logo${light ? ' logo--light' : ''}`}>
      <LogoMark size={size} />
      <span className="logo-word">MailFlow</span>
    </span>
  );
}
