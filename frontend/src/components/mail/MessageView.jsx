import {
  AlertTriangle, Archive, Check, ChevronUp, Clock, Download, FileText, Forward, MoreHorizontal, Printer, Reply, ReplyAll,
  ShieldCheck, Star, Tag, Trash2, Undo2, XCircle, Mail, ShieldAlert,
} from 'lucide-react';
import { useState } from 'react';
import { mailService } from '../../services/mailService.js';
import { formatBytes, formatFullDate, localPart, senderName } from '../../utils/mail.js';
import { Avatar } from './Avatar.jsx';
import { Popover } from './Popover.jsx';

export function EmptyPreview() {
  return (
    <div className="empty-preview">
      <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M21.2 8.4c.5.38.8.97.8 1.6v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V10a2 2 0 0 1 .8-1.6l8-6a2 2 0 0 1 2.4 0l8 6Z" />
        <path d="m22 10-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 10" />
      </svg>
      <h2>Select an email to read</h2>
      <p>Your message preview will appear here.</p>
    </div>
  );
}

function ToolbarButton({ label, icon: Icon, onClick, on }) {
  return (
    <button type="button" className={`tool-btn tool-btn--lg${on ? ' tool-btn--star' : ''}`} aria-label={label} title={label} aria-pressed={on} onClick={onClick}>
      <Icon size={21} fill={on ? 'currentColor' : 'none'} />
    </button>
  );
}

function recipientSummary(message, me) {
  const all = [...message.toAddresses, ...message.ccAddresses];
  const names = all.map((address) => (address === me ? 'me' : localPart(address)));
  const shown = names.slice(0, 2).join(', ');
  return `to ${shown}${names.length > 2 ? ` +${names.length - 2}` : ''}`;
}

function DeliveryNotice({ message }) {
  if (message.folder !== 'SENT' || message.deliveryStatus === 'NONE') return null;
  const results = message.deliveryDetail ?? [];
  const pending = results.filter((r) => r.status === 'pending').map((r) => r.address);
  const failed = results.filter((r) => r.status === 'failed');
  return (
    <div className="delivery">
      {failed.length > 0 && (
        <div className="notice notice--error"><AlertTriangle size={18} />
          <div><strong>Not delivered to {failed.map((f) => f.address).join(', ')}.</strong><span> {failed[0].reason}</span></div></div>
      )}
      {pending.length > 0 && (
        <div className="notice notice--wait"><Clock size={18} />
          <div><strong>Waiting to send to {pending.join(', ')}.</strong><span> These addresses are on other mail providers. The message goes out once your administrator connects a mail server.</span></div></div>
      )}
      {failed.length === 0 && pending.length === 0 && <div className="notice notice--ok"><Check size={18} /><div><strong>Delivered.</strong></div></div>}
    </div>
  );
}

export function MessageView({ message, labels, me, onReply, onReplyAll, onForward, onAction, onLabelToggle }) {
  const [expanded, setExpanded] = useState(false);
  const [more, setMore] = useState(false);
  const folder = message.folder;
  const inTrash = folder === 'TRASH';
  const inSpam = folder === 'SPAM';

  return (
    <article className="detail print-area">
      <div className="detail__tools no-print">
        <div className="detail__reply">
          <button type="button" className="text-btn" onClick={onReply} title="Reply"><Reply size={19} /><span className="text-btn__label">Reply</span></button>
          <button type="button" className="text-btn" onClick={onReplyAll} title="Reply all"><ReplyAll size={19} /><span className="text-btn__label">Reply all</span></button>
          <button type="button" className="text-btn" onClick={onForward} title="Forward"><Forward size={19} /><span className="text-btn__label">Forward</span></button>
        </div>
        <div className="detail__icons">
          {inTrash ? (
            <>
              <ToolbarButton label="Restore" icon={Undo2} onClick={() => onAction('restore', { toast: 'Restored' })} />
              <ToolbarButton label="Delete forever" icon={XCircle} onClick={() => onAction('deleteForever', { confirm: true })} />
            </>
          ) : (
            <>
              {folder !== 'ARCHIVE' && <ToolbarButton label="Archive" icon={Archive} onClick={() => onAction('archive', { toast: 'Archived' })} />}
              <ToolbarButton label="Delete" icon={Trash2} onClick={() => onAction('trash', { toast: 'Moved to Trash' })} />
            </>
          )}
          <ToolbarButton label={message.isStarred ? 'Remove star' : 'Add star'} icon={Star} on={message.isStarred} onClick={() => onAction(message.isStarred ? 'unstar' : 'star')} />
          <ToolbarButton label="Print" icon={Printer} onClick={() => window.print()} />
          <div className="relative">
            <ToolbarButton label="More actions" icon={MoreHorizontal} onClick={() => setMore((v) => !v)} />
            <Popover open={more} onClose={() => setMore(false)} className="popover--menu popover--right" label="More actions">
              <button type="button" className="menu-row" onClick={() => { setMore(false); onAction('markUnread', { toast: 'Marked as unread', leave: true }); }}><Mail size={17} />Mark as unread</button>
              {inSpam
                ? <button type="button" className="menu-row" onClick={() => { setMore(false); onAction('notSpam', { toast: 'Moved to Inbox' }); }}><ShieldCheck size={17} />Not spam</button>
                : !inTrash && <button type="button" className="menu-row" onClick={() => { setMore(false); onAction('spam', { toast: 'Reported as spam' }); }}><ShieldAlert size={17} />Report spam</button>}
              {(folder === 'ARCHIVE' || inSpam) && <button type="button" className="menu-row" onClick={() => { setMore(false); onAction('moveToInbox', { toast: 'Moved to Inbox' }); }}><Undo2 size={17} />Move to inbox</button>}
              <div className="menu-sep" />
              <h3 className="popover__title"><Tag size={15} />Label as</h3>
              {labels.length === 0 && <p className="popover__empty">No labels yet.</p>}
              {labels.map((label) => {
                const has = message.labels.some((l) => l.id === label.id);
                return (
                  <button key={label.id} type="button" className="menu-row" onClick={() => { setMore(false); onLabelToggle(label, !has); }}>
                    <span className="dot" style={{ background: label.color }} /><span>{label.name}</span>{has && <Check size={16} className="menu-row__check" />}
                  </button>
                );
              })}
            </Popover>
          </div>
        </div>
      </div>

      <div className="detail__scroll">
        <div className="detail__title">
          <h1>{message.subject || '(no subject)'}</h1>
          {message.labels.length > 0 && (
            <div className="detail__labels">
              {message.labels.map((label) => (
                <span key={label.id} className="label-chip" style={{ '--chip': label.color }}>{label.name}</span>
              ))}
            </div>
          )}
        </div>

        <DeliveryNotice message={message} />

        <section className="msg-card">
          <header className="msg-card__head">
            <Avatar name={senderName(message)} address={message.fromAddress} size={56} />
            <div className="msg-card__who">
              <div className="msg-card__name">
                <strong>{senderName(message)}</strong>
                <span className="msg-card__addr">{message.fromAddress}</span>
                {message.senderVerified && (
                  <span className="verified" title="Sent by an authenticated MailFlow account"><ShieldCheck size={15} />Verified</span>
                )}
              </div>
              <button type="button" className="msg-card__to no-print" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded}>
                {recipientSummary(message, me)}
              </button>
            </div>
            <div className="msg-card__date">
              <time>{formatFullDate(message.receivedAt)}</time>
              <button type="button" className={`icon-btn no-print${expanded ? '' : ' flip'}`} aria-label={expanded ? 'Hide details' : 'Show details'} onClick={() => setExpanded((v) => !v)}><ChevronUp size={19} /></button>
            </div>
          </header>

          {(expanded || message.folder === 'DRAFTS') && (
            <div className="recipients">
              {message.toAddresses.length > 0 && <div><span>To:</span>{message.toAddresses.map((a) => <span key={a} className="rcpt">{a}</span>)}</div>}
              {message.ccAddresses.length > 0 && <div><span>Cc:</span>{message.ccAddresses.map((a) => <span key={a} className="rcpt">{a}</span>)}</div>}
              {message.bccAddresses.length > 0 && <div><span>Bcc:</span>{message.bccAddresses.map((a) => <span key={a} className="rcpt">{a}</span>)}</div>}
            </div>
          )}

          <div className="mail-body" dangerouslySetInnerHTML={{ __html: message.html }} />

          {message.attachments.length > 0 && (
            <ul className="attachments">
              {message.attachments.map((file) => (
                <li key={file.id} className="attachment">
                  <span className="attachment__icon"><FileText size={22} /></span>
                  <span className="attachment__name"><strong>{file.filename}</strong><small>{formatBytes(file.sizeBytes)}</small></span>
                  <a className="icon-btn no-print" href={mailService.downloadUrl(file.id)} download={file.filename} aria-label={`Download ${file.filename}`}><Download size={20} /></a>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </article>
  );
}

export function DetailSkeleton() {
  return (
    <div className="detail detail--loading" aria-busy="true">
      <div className="skeleton skeleton--bar" />
      <div className="skeleton skeleton--title" />
      <div className="skeleton skeleton--card" />
    </div>
  );
}
