import { Archive, FileText, Inbox, Plus, Send, Settings, ShieldAlert, SquarePen, Star, Trash2, HardDrive } from 'lucide-react';
import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useMail } from '../../context/MailContext.jsx';
import { mailService } from '../../services/mailService.js';
import { Logo } from '../Logo.jsx';
import { formatBytes } from '../../utils/mail.js';
import { Popover } from './Popover.jsx';

export const LABEL_COLORS = ['#2563eb', '#0d9488', '#9333ea', '#ea580c', '#db2777', '#16a34a', '#ca8a04', '#475569'];

const NAV = [
  { to: '/mail/inbox', label: 'Inbox', icon: Inbox, count: (s) => s.unread.INBOX },
  { to: '/mail/starred', label: 'Starred', icon: Star },
  { to: '/mail/sent', label: 'Sent', icon: Send },
  { to: '/mail/drafts', label: 'Drafts', icon: FileText, count: (s) => s.drafts },
  { to: '/mail/spam', label: 'Spam', icon: ShieldAlert, count: (s) => s.unread.SPAM },
  { to: '/mail/trash', label: 'Trash', icon: Trash2 },
  { to: '/mail/archive', label: 'Archive', icon: Archive },
];

function NewLabel({ onDone }) {
  const { refreshSummary, notify, notifyError } = useMail();
  const [name, setName] = useState('');
  const [color, setColor] = useState(LABEL_COLORS[0]);
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      await mailService.createLabel({ name: name.trim(), color });
      await refreshSummary();
      notify(`Label “${name.trim()}” created`);
      onDone();
    } catch (error) {
      notifyError(error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="label-form" onSubmit={submit}>
      <label htmlFor="new-label">New label</label>
      <input id="new-label" autoFocus value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder="Label name" />
      <div className="swatches" role="radiogroup" aria-label="Label colour">
        {LABEL_COLORS.map((value) => (
          <button key={value} type="button" role="radio" aria-checked={color === value} aria-label={value}
            className={`swatch${color === value ? ' swatch--on' : ''}`} style={{ background: value }} onClick={() => setColor(value)} />
        ))}
      </div>
      <div className="label-form__actions">
        <button type="button" className="btn btn--ghost btn--sm" onClick={onDone}>Cancel</button>
        <button type="submit" className="btn btn--primary btn--sm" disabled={busy || !name.trim()}>Create</button>
      </div>
    </form>
  );
}

export function Sidebar({ onNavigate }) {
  const { summary, openCompose } = useMail();
  const [labelOpen, setLabelOpen] = useState(false);
  const storage = summary?.storage;
  const percent = storage?.quotaBytes ? Math.min(100, (storage.usedBytes / storage.quotaBytes) * 100) : 0;
  const link = ({ isActive }) => `nav-item${isActive ? ' nav-item--active' : ''}`;

  return (
    <aside className="mail-side" aria-label="Mailbox">
      <div className="mail-side__brand"><Logo size={36} /></div>

      <button type="button" className="compose-btn" onClick={() => { openCompose(); onNavigate?.(); }}>
        <SquarePen size={19} />Compose
      </button>

      <nav className="mail-side__nav">
        <h2 className="side-heading">Mailbox</h2>
        {NAV.map(({ to, label, icon: Icon, count }) => {
          const n = summary && count ? count(summary) : 0;
          return (
            <NavLink key={to} to={to} className={link} onClick={onNavigate}>
              <Icon size={20} /><span>{label}</span>
              {n > 0 && <span className="count" aria-label={`${n} ${label === 'Drafts' ? 'drafts' : 'unread'}`}>{n}</span>}
            </NavLink>
          );
        })}

        <div className="side-heading side-heading--row">
          <h2>Labels</h2>
          <div className="relative">
            <button type="button" className="icon-btn" aria-label="Create label" onClick={() => setLabelOpen((v) => !v)}><Plus size={17} /></button>
            <Popover open={labelOpen} onClose={() => setLabelOpen(false)} className="popover--label" label="Create label">
              <NewLabel onDone={() => setLabelOpen(false)} />
            </Popover>
          </div>
        </div>
        {summary?.labels.map((label) => (
          <NavLink key={label.id} to={`/mail/label/${label.id}`} className={link} onClick={onNavigate}>
            <span className="dot" style={{ background: label.color }} /><span>{label.name}</span>
            {label.unread > 0 && <span className="count">{label.unread}</span>}
          </NavLink>
        ))}
        {summary && summary.labels.length === 0 && <p className="side-empty">No labels yet. Use + to add one.</p>}
      </nav>

      <div className="mail-side__foot">
        <NavLink to="/mail/settings" className={link} onClick={onNavigate}><Settings size={20} /><span>Settings</span></NavLink>
        <div className="storage" aria-label="Storage usage">
          <div className="storage__row"><strong><HardDrive size={16} />Storage</strong></div>
          <div className="storage__bar" role="progressbar" aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${percent}%` }} />
          </div>
          <p>{storage ? `${formatBytes(storage.usedBytes)} of ${formatBytes(storage.quotaBytes)} used` : ' '}</p>
        </div>
      </div>
    </aside>
  );
}
