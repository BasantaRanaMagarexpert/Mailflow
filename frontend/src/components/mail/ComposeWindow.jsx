import { Loader2, Minus, Paperclip, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useMail } from '../../context/MailContext.jsx';
import { getErrorInfo } from '../../services/api.js';
import { mailService } from '../../services/mailService.js';
import { formatBytes, signatureHtml } from '../../utils/mail.js';
import { RecipientInput } from './RecipientInput.jsx';
import { RichTextEditor } from './RichTextEditor.jsx';

const FALLBACK_LIMITS = { maxFileBytes: 10 * 1024 * 1024, maxFilesPerMessage: 10 };

export function ComposeWindow({ init }) {
  const { user } = useAuth();
  const { closeCompose, notify, reloadLists, confirm } = useMail();

  const [to, setTo] = useState(init.to ?? []);
  const [cc, setCc] = useState(init.cc ?? []);
  const [bcc, setBcc] = useState(init.bcc ?? []);
  const [showCc, setShowCc] = useState((init.cc ?? []).length > 0);
  const [showBcc, setShowBcc] = useState((init.bcc ?? []).length > 0);
  const [subject, setSubject] = useState(init.subject ?? '');
  const [attachments, setAttachments] = useState(init.attachments ?? []);
  const [uploads, setUploads] = useState([]);
  const [minimized, setMinimized] = useState(false);
  const [busy, setBusy] = useState(null); // 'send' | 'save' | 'discard'
  const [error, setError] = useState(null);
  const [savedAt, setSavedAt] = useState(null);
  const [tick, setTick] = useState(0); // bumps on every edit so autosave can wait for typing to stop
  const [limits, setLimits] = useState(FALLBACK_LIMITS);

  const editor = useRef(null);
  const refs = { to: useRef(null), cc: useRef(null), bcc: useRef(null) };
  const fileInput = useRef(null);
  const draftId = useRef(init.draftId ?? null);
  const saving = useRef(Promise.resolve());
  const edited = useRef(false);
  const finished = useRef(false);

  const initialHtml = useMemo(() => init.html ?? `<p><br></p>${signatureHtml(user.signature)}`, []); // eslint-disable-line react-hooks/exhaustive-deps
  const touch = useCallback(() => { edited.current = true; setTick((n) => n + 1); }, []);

  useEffect(() => { mailService.limits().then(setLimits).catch(() => {}); }, []);

  // Forwarding copies the original files so the forward owns its own attachments.
  const copiedForward = useRef(false);
  useEffect(() => {
    if (!init.forwardAttachmentIds?.length || copiedForward.current) return;
    copiedForward.current = true;
    setAttachments([]);
    mailService.copyAttachments(init.forwardAttachmentIds).then(setAttachments).catch((e) => setError(getErrorInfo(e).message));
  }, [init.forwardAttachmentIds]);

  const collect = () => {
    const parts = { to: refs.to.current?.collect() ?? { emails: to, invalid: [] }, cc: refs.cc.current?.collect() ?? { emails: cc, invalid: [] }, bcc: refs.bcc.current?.collect() ?? { emails: bcc, invalid: [] } };
    return { parts, invalid: [...parts.to.invalid, ...parts.cc.invalid, ...parts.bcc.invalid] };
  };

  const payload = (parts) => ({
    ...(draftId.current ? { draftId: draftId.current } : {}),
    to: parts.to.emails, cc: parts.cc.emails, bcc: parts.bcc.emails,
    subject: subject.trim(), html: editor.current.getHtml(), attachmentIds: attachments.map((a) => a.id),
  });

  const hasContent = () => {
    const { parts } = collect();
    return parts.to.emails.length + parts.cc.emails.length + parts.bcc.emails.length > 0 || subject.trim() || attachments.length > 0 || !editor.current.isEmpty();
  };

  // Saves run one at a time so a quick Send never races an autosave and creates two copies.
  const saveDraft = useCallback(() => {
    const run = async () => {
      const { parts } = collect();
      const saved = await mailService.saveDraft(payload(parts));
      draftId.current = saved.id;
      setSavedAt(new Date());
      return saved;
    };
    saving.current = saving.current.catch(() => {}).then(run);
    return saving.current;
  }); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!edited.current || finished.current) return undefined;
    const timer = setTimeout(() => {
      if (hasContent()) saveDraft().catch(() => {});
    }, 4000);
    return () => clearTimeout(timer);
  }, [tick]); // eslint-disable-line react-hooks/exhaustive-deps

  async function onSaveDraft() {
    setError(null);
    const { invalid } = collect();
    if (invalid.length) return setError(`“${invalid[0]}” is not a valid email address.`);
    setBusy('save');
    try { await saveDraft(); reloadLists(); notify('Draft saved'); } catch (e) { setError(getErrorInfo(e).message); } finally { setBusy(null); }
  }

  async function onClose() {
    if (busy) return;
    if (!hasContent() || !edited.current) { finished.current = true; closeCompose(); return; }
    setBusy('save');
    try {
      await saveDraft();
      finished.current = true;
      reloadLists();
      notify('Draft saved');
      closeCompose();
    } catch (e) {
      setError(`${getErrorInfo(e).message} Your message was not saved.`);
    } finally { setBusy(null); }
  }

  async function onDiscard() {
    if (hasContent()) {
      const ok = await confirm({ title: 'Discard this message?', message: 'Your draft and its attachments will be deleted.', confirmLabel: 'Discard', danger: true });
      if (!ok) return;
    }
    setBusy('discard');
    try {
      await saving.current.catch(() => {});
      if (draftId.current) await mailService.bulk([draftId.current], 'deleteForever');
      else await Promise.all(attachments.map((a) => mailService.removeAttachment(a.id).catch(() => {})));
      finished.current = true;
      reloadLists();
      closeCompose();
    } catch (e) { setError(getErrorInfo(e).message); } finally { setBusy(null); }
  }

  async function onSend() {
    setError(null);
    const { parts, invalid } = collect();
    if (invalid.length) return setError(`“${invalid[0]}” is not a valid email address.`);
    if (parts.to.emails.length + parts.cc.emails.length + parts.bcc.emails.length === 0) return setError('Add at least one recipient.');
    if (uploads.length) return setError('Wait for the attachments to finish uploading.');
    if (!subject.trim()) {
      const ok = await confirm({ title: 'Send without a subject?', message: 'This message has no subject.', confirmLabel: 'Send anyway' });
      if (!ok) return;
    }
    setBusy('send');
    try {
      await saving.current.catch(() => {});
      const { delivery } = await mailService.send(payload(parts));
      finished.current = true;
      const waiting = delivery.results.filter((r) => r.status === 'pending').map((r) => r.address);
      const failed = delivery.results.filter((r) => r.status === 'failed').map((r) => r.address);
      if (failed.length) notify(`Could not deliver to ${failed.join(', ')}. See your inbox for details.`, { type: 'error' });
      else if (waiting.length) notify(`Sent. ${waiting.length === 1 ? waiting[0] : `${waiting.length} external recipients`} will receive it once a mail server is connected.`);
      else notify('Message sent');
      reloadLists();
      closeCompose();
    } catch (e) { setError(getErrorInfo(e).message); } finally { setBusy(null); }
  }

  async function addFiles(fileList) {
    const files = [...fileList];
    if (attachments.length + uploads.length + files.length > limits.maxFilesPerMessage) {
      return setError(`You can attach up to ${limits.maxFilesPerMessage} files.`);
    }
    setError(null);
    for (const file of files) {
      if (file.size > limits.maxFileBytes) { setError(`${file.name} is larger than ${formatBytes(limits.maxFileBytes)}.`); continue; }
      const key = `${file.name}-${Date.now()}-${Math.random()}`;
      setUploads((u) => [...u, { key, name: file.name, progress: 0 }]);
      try {
        const saved = await mailService.uploadAttachment(file, (progress) => setUploads((u) => u.map((x) => (x.key === key ? { ...x, progress } : x))));
        setAttachments((a) => [...a, saved]);
        touch();
      } catch (e) { setError(getErrorInfo(e).message); } finally { setUploads((u) => u.filter((x) => x.key !== key)); }
    }
  }

  function removeAttachment(file) {
    setAttachments((a) => a.filter((x) => x.id !== file.id));
    mailService.removeAttachment(file.id).catch(() => {});
    touch();
  }

  const heading = subject.trim() || 'New message';

  return (
    <div className={`compose${minimized ? ' compose--min' : ''}`} role="dialog" aria-label="New message">
      <header className="compose__head">
        <strong>{heading}</strong>
        <div>
          <button type="button" className="icon-btn icon-btn--light" aria-label={minimized ? 'Expand' : 'Minimize'} onClick={() => setMinimized((v) => !v)}><Minus size={18} /></button>
          <button type="button" className="icon-btn icon-btn--light" aria-label="Save and close" onClick={onClose}><X size={18} /></button>
        </div>
      </header>

      <div className="compose__body" hidden={minimized}>
        <RecipientInput ref={refs.to} id="to" label="To" value={to} onChange={(v) => { setTo(v); touch(); }} autoFocus={!init.to?.length}
          suffix={<span className="rcpt-toggles">{!showCc && <button type="button" onClick={() => setShowCc(true)}>Cc</button>}{!showBcc && <button type="button" onClick={() => setShowBcc(true)}>Bcc</button>}</span>} />
        {showCc && <RecipientInput ref={refs.cc} id="cc" label="Cc" value={cc} onChange={(v) => { setCc(v); touch(); }} />}
        {showBcc && <RecipientInput ref={refs.bcc} id="bcc" label="Bcc" value={bcc} onChange={(v) => { setBcc(v); touch(); }} />}

        <div className="compose__subject">
          <label htmlFor="subject">Subject</label>
          <input id="subject" value={subject} maxLength={300} onChange={(e) => { setSubject(e.target.value); touch(); }} />
        </div>

        <RichTextEditor ref={editor} initialHtml={initialHtml} onChange={touch} />

        {(attachments.length > 0 || uploads.length > 0) && (
          <ul className="compose__files">
            {attachments.map((file) => (
              <li key={file.id}><Paperclip size={15} /><span>{file.filename}</span><small>{formatBytes(file.sizeBytes)}</small>
                <button type="button" aria-label={`Remove ${file.filename}`} onClick={() => removeAttachment(file)}><X size={14} /></button></li>
            ))}
            {uploads.map((file) => (
              <li key={file.key} className="is-uploading"><Loader2 size={15} className="spin" /><span>{file.name}</span><small>{file.progress}%</small></li>
            ))}
          </ul>
        )}

        {error && <p className="compose__error" role="alert">{error}</p>}

        <footer className="compose__foot">
          <button type="button" className="btn btn--primary" onClick={onSend} disabled={Boolean(busy)}>
            {busy === 'send' ? <><Loader2 size={17} className="spin" />Sending</> : 'Send'}
          </button>
          <input ref={fileInput} type="file" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
          <button type="button" className="icon-btn icon-btn--lg" aria-label="Attach files" title="Attach files" onClick={() => fileInput.current.click()}><Paperclip size={20} /></button>
          <button type="button" className="text-btn" onClick={onSaveDraft} disabled={Boolean(busy)}>{busy === 'save' ? 'Saving' : 'Save draft'}</button>
          <span className="compose__saved">{savedAt ? `Draft saved ${savedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''}</span>
          <button type="button" className="icon-btn icon-btn--lg compose__discard" aria-label="Discard draft" title="Discard draft" onClick={onDiscard} disabled={Boolean(busy)}><Trash2 size={19} /></button>
        </footer>
      </div>
    </div>
  );
}
