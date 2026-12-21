import { Check, Loader2, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useMail } from '../../context/MailContext.jsx';
import { LABEL_COLORS } from '../../components/mail/Sidebar.jsx';
import { getErrorInfo } from '../../services/api.js';
import { accountService, mailService } from '../../services/mailService.js';
import { generatePassword } from '../../utils/password.js';

function Section({ title, description, children }) {
  return (
    <section className="settings-card">
      <h2>{title}</h2>
      {description && <p className="muted">{description}</p>}
      {children}
    </section>
  );
}

function useSave() {
  const [state, setState] = useState({ busy: false, error: null, done: false });
  const run = async (fn) => {
    setState({ busy: true, error: null, done: false });
    try { await fn(); setState({ busy: false, error: null, done: true }); return true; }
    catch (error) { setState({ busy: false, error: getErrorInfo(error), done: false }); return false; }
  };
  return [state, run];
}

function SaveRow({ state, label = 'Save changes' }) {
  return (
    <div className="settings-actions">
      <button type="submit" className="btn btn--primary" disabled={state.busy}>{state.busy ? <><Loader2 size={17} className="spin" />Saving</> : label}</button>
      {state.done && <span className="saved"><Check size={16} />Saved</span>}
      {state.error && !Object.keys(state.error.fieldErrors).length && <span className="field-error" role="alert">{state.error.message}</span>}
    </div>
  );
}

function Profile() {
  const { user, refreshUser } = useAuth();
  const [name, setName] = useState(user.displayName);
  const [state, run] = useSave();
  return (
    <Section title="Profile" description="Your name appears on messages you send.">
      <form onSubmit={(e) => { e.preventDefault(); run(async () => { await accountService.updateProfile(name); await refreshUser(); }); }}>
        <div className="field"><label htmlFor="pf-name">Display name</label><input id="pf-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} required /></div>
        <div className="field"><label htmlFor="pf-email">Email address</label><input id="pf-email" value={user.email} disabled /></div>
        <SaveRow state={state} />
      </form>
    </Section>
  );
}

function Signature() {
  const { user, refreshUser } = useAuth();
  const [text, setText] = useState(user.signature ?? '');
  const [state, run] = useSave();
  return (
    <Section title="Signature" description="Added to the bottom of new messages and replies.">
      <form onSubmit={(e) => { e.preventDefault(); run(async () => { await accountService.updateSignature(text); await refreshUser(); }); }}>
        <div className="field"><label htmlFor="sig" className="visually-hidden">Signature</label>
          <textarea id="sig" rows={4} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Best regards,\nYour name'} /></div>
        <SaveRow state={state} />
      </form>
    </Section>
  );
}

function Password() {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '' });
  const [state, run] = useSave();
  const field = (key) => state.error?.fieldErrors?.[key]?.[0];
  return (
    <Section title="Password" description="Changing your password signs you out on all your other devices.">
      <form onSubmit={async (e) => { e.preventDefault(); if (await run(() => accountService.changePassword(form.currentPassword, form.newPassword))) setForm({ currentPassword: '', newPassword: '' }); }}>
        <div className="field"><label htmlFor="pw-cur">Current password</label>
          <input id="pw-cur" type="password" autoComplete="current-password" value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} required aria-invalid={Boolean(field('currentPassword'))} />
          {field('currentPassword') && <p className="field-error">{field('currentPassword')}</p>}</div>
        <div className="field"><label htmlFor="pw-new">New password</label>
          <input id="pw-new" type="password" autoComplete="new-password" value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} required aria-invalid={Boolean(field('newPassword'))} />
          {field('newPassword') ? <p className="field-error">{field('newPassword')}</p> : <p className="hint">At least 10 characters with upper and lower case letters, a number and a symbol.</p>}
          <button type="button" className="link-btn" onClick={() => setForm({ ...form, newPassword: generatePassword() })}>Suggest a strong password</button>
          {form.newPassword && <code className="suggested">{form.newPassword}</code>}</div>
        <SaveRow state={state} label="Change password" />
      </form>
    </Section>
  );
}

function Labels() {
  const { summary, refreshSummary, notify, notifyError, confirm } = useMail();
  const [editing, setEditing] = useState(null); // { id, name, color }
  const [fresh, setFresh] = useState({ name: '', color: LABEL_COLORS[0] });

  async function guarded(fn, success) {
    try { await fn(); await refreshSummary(); if (success) notify(success); } catch (error) { notifyError(error); }
  }

  return (
    <Section title="Labels" description="Group related mail. Deleting a label does not delete the messages.">
      <ul className="label-list">
        {summary?.labels.map((label) => (
          <li key={label.id}>
            {editing?.id === label.id ? (
              <form className="label-edit" onSubmit={(e) => { e.preventDefault(); guarded(() => mailService.updateLabel(label.id, { name: editing.name.trim(), color: editing.color }), 'Label updated').then(() => setEditing(null)); }}>
                <input value={editing.name} maxLength={30} onChange={(e) => setEditing({ ...editing, name: e.target.value })} aria-label="Label name" autoFocus />
                <span className="swatches">{LABEL_COLORS.map((c) => <button key={c} type="button" aria-label={c} className={`swatch${editing.color === c ? ' swatch--on' : ''}`} style={{ background: c }} onClick={() => setEditing({ ...editing, color: c })} />)}</span>
                <button type="submit" className="btn btn--primary btn--sm">Save</button>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEditing(null)}>Cancel</button>
              </form>
            ) : (
              <>
                <span className="dot" style={{ background: label.color }} /><span className="label-list__name">{label.name}</span>
                <button type="button" className="icon-btn" aria-label={`Edit ${label.name}`} onClick={() => setEditing({ id: label.id, name: label.name, color: label.color })}><Pencil size={16} /></button>
                <button type="button" className="icon-btn" aria-label={`Delete ${label.name}`} onClick={async () => { if (await confirm({ title: `Delete “${label.name}”?`, message: 'The label is removed from all messages. The messages stay where they are.', confirmLabel: 'Delete label', danger: true })) guarded(() => mailService.deleteLabel(label.id), 'Label deleted'); }}><Trash2 size={16} /></button>
              </>
            )}
          </li>
        ))}
        {summary && summary.labels.length === 0 && <li className="muted">No labels yet.</li>}
      </ul>
      <form className="label-edit label-edit--new" onSubmit={(e) => { e.preventDefault(); if (!fresh.name.trim()) return; guarded(() => mailService.createLabel({ name: fresh.name.trim(), color: fresh.color }), 'Label created').then(() => setFresh({ name: '', color: LABEL_COLORS[0] })); }}>
        <input value={fresh.name} maxLength={30} placeholder="New label name" aria-label="New label name" onChange={(e) => setFresh({ ...fresh, name: e.target.value })} />
        <span className="swatches">{LABEL_COLORS.map((c) => <button key={c} type="button" aria-label={c} className={`swatch${fresh.color === c ? ' swatch--on' : ''}`} style={{ background: c }} onClick={() => setFresh({ ...fresh, color: c })} />)}</span>
        <button type="submit" className="btn btn--primary btn--sm" disabled={!fresh.name.trim()}>Add label</button>
      </form>
    </Section>
  );
}

export function SettingsPage() {
  return (
    <div className="settings">
      <h1>Account settings</h1>
      <Profile />
      <Signature />
      <Labels />
      <Password />
    </div>
  );
}
