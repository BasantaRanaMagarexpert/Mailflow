import { avatarColors, initialsOf } from '../../utils/mail.js';

export function Avatar({ name, address, size = 40 }) {
  const { background, color } = avatarColors(address || name);
  return (
    <span
      className="mail-avatar"
      style={{ width: size, height: size, background, color, fontSize: Math.round(size * 0.36) }}
      aria-hidden="true"
    >
      {initialsOf(name || address)}
    </span>
  );
}
