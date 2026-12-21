import { X } from 'lucide-react';
import { forwardRef, useImperativeHandle, useState } from 'react';
import { isValidEmail } from '../../utils/mail.js';

const tokenize = (raw) => raw.split(/[,;\s]+/).map((t) => t.replace(/^<|>$/g, '').trim().toLowerCase()).filter(Boolean);

/** Chip input for email addresses. Any address is allowed, including Gmail, Outlook and Yahoo. */
export const RecipientInput = forwardRef(function RecipientInput({ id, label, value, onChange, autoFocus, suffix }, ref) {
  const [text, setText] = useState('');
  const [problem, setProblem] = useState(null);

  function commit(raw = text) {
    const tokens = tokenize(raw);
    const good = tokens.filter(isValidEmail);
    const bad = tokens.filter((t) => !isValidEmail(t));
    if (good.length) onChange([...new Set([...value, ...good])]);
    setText(bad.join(' '));
    setProblem(bad[0] ? `“${bad[0]}” is not a valid email address.` : null);
  }

  useImperativeHandle(ref, () => ({
    // Used when sending: includes an address typed but not yet turned into a chip.
    collect() {
      const tokens = tokenize(text);
      return { emails: [...new Set([...value, ...tokens.filter(isValidEmail)])], invalid: tokens.filter((t) => !isValidEmail(t)) };
    },
  }));

  function onKeyDown(event) {
    if (['Enter', ',', ';', ' '].includes(event.key) && text.trim()) { event.preventDefault(); commit(); }
    else if (event.key === 'Tab' && text.trim()) commit();
    else if (event.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1));
  }

  return (
    <div className="rcpt-field">
      <label htmlFor={id}>{label}</label>
      <div className="rcpt-field__box">
        {value.map((address) => (
          <span key={address} className="rcpt-chip">{address}
            <button type="button" aria-label={`Remove ${address}`} onClick={() => onChange(value.filter((a) => a !== address))}><X size={13} /></button>
          </span>
        ))}
        <input id={id} value={text} autoFocus={autoFocus} autoComplete="off" spellCheck={false} aria-invalid={Boolean(problem)}
          onChange={(e) => { setText(e.target.value); if (problem) setProblem(null); }} onKeyDown={onKeyDown} onBlur={() => text.trim() && commit()}
          onPaste={(e) => { e.preventDefault(); commit(`${text} ${e.clipboardData.getData('text')}`); }} />
      </div>
      {suffix}
      {problem && <p className="rcpt-field__error">{problem}</p>}
    </div>
  );
});
