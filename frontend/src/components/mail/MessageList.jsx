import {
  Archive, ChevronLeft, ChevronRight, Clock, FolderInput, MailOpen, Mail, Paperclip, RefreshCw, ShieldAlert, ShieldCheck,
  Star, Tag, Trash2, Undo2, XCircle, Check, AlertTriangle,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatListDate, localPart, senderName } from '../../utils/mail.js';
import { Avatar } from './Avatar.jsx';
import { Popover } from './Popover.jsx';

function IconButton({ label, icon: Icon, onClick, disabled, active }) {
  return (
    <button type="button" className={`tool-btn${active ? ' tool-btn--on' : ''}`} aria-label={label} title={label} disabled={disabled} onClick={onClick}>
      <Icon size={20} />
    </button>
  );
}

function LabelMenu({ labels, selectedItems, disabled, onToggle }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <IconButton label="Label as" icon={Tag} disabled={disabled} onClick={() => setOpen((v) => !v)} />
      <Popover open={open} onClose={() => setOpen(false)} className="popover--menu" label="Label as">
        <h3 className="popover__title">Label as</h3>
        {labels.length === 0 && <p className="popover__empty">No labels yet. Create one from the sidebar.</p>}
        {labels.map((label) => {
          const have = selectedItems.filter((m) => m.labels.some((l) => l.id === label.id)).length;
          const all = have === selectedItems.length && have > 0;
          return (
            <button key={label.id} type="button" className="menu-row" onClick={() => { onToggle(label, !all); setOpen(false); }}>
              <span className="dot" style={{ background: label.color }} />
              <span>{label.name}</span>
              {all && <Check size={16} className="menu-row__check" />}
              {!all && have > 0 && <span className="menu-row__some">some</span>}
            </button>
          );
        })}
      </Popover>
    </div>
  );
}

function MoveMenu({ view, disabled, onMove }) {
  const [open, setOpen] = useState(false);
  const targets = [
    ['moveToInbox', 'Inbox', 'INBOX'], ['archive', 'Archive', 'ARCHIVE'], ['spam', 'Spam', 'SPAM'], ['trash', 'Trash', 'TRASH'],
  ].filter(([, , folder]) => folder !== view);
  return (
    <div className="relative">
      <IconButton label="Move to" icon={FolderInput} disabled={disabled} onClick={() => setOpen((v) => !v)} />
      <Popover open={open} onClose={() => setOpen(false)} className="popover--menu" label="Move to">
        <h3 className="popover__title">Move to</h3>
        {targets.map(([action, label]) => (
          <button key={action} type="button" className="menu-row" onClick={() => { onMove(action, label); setOpen(false); }}>{label}</button>
        ))}
      </Popover>
    </div>
  );
}

export function ListToolbar({ view, selectedItems, allChecked, someChecked, onToggleAll, labels, onRefresh, refreshing, onAction, onLabelToggle, onDeleteForever }) {
  const checkbox = useRef(null);
  useEffect(() => { if (checkbox.current) checkbox.current.indeterminate = someChecked && !allChecked; }, [someChecked, allChecked]);

  const none = selectedItems.length === 0;
  const anyUnread = selectedItems.some((m) => !m.isRead);
  const inTrash = view === 'TRASH';
  const inSpam = view === 'SPAM';
  const inDrafts = view === 'DRAFTS';

  return (
    <div className="list-tools" role="toolbar" aria-label="Message actions">
      <input ref={checkbox} type="checkbox" className="check-box" checked={allChecked} onChange={onToggleAll} aria-label="Select all messages" />
      <span className="list-tools__sep" />
      <button type="button" className="tool-btn" aria-label="Refresh" title="Refresh" onClick={onRefresh}><RefreshCw size={20} className={refreshing ? 'spin' : ''} /></button>
      <span className="list-tools__sep" />

      {!inDrafts && (
        <IconButton label={anyUnread || none ? 'Mark as read' : 'Mark as unread'} icon={anyUnread || none ? MailOpen : Mail} disabled={none}
          onClick={() => onAction(anyUnread ? 'markRead' : 'markUnread')} />
      )}
      {!inDrafts && !inTrash && !inSpam && view !== 'ARCHIVE' && <IconButton label="Archive" icon={Archive} disabled={none} onClick={() => onAction('archive', { toast: 'Archived' })} />}
      {view === 'ARCHIVE' && <IconButton label="Move to inbox" icon={Undo2} disabled={none} onClick={() => onAction('moveToInbox', { toast: 'Moved to Inbox' })} />}
      {!inDrafts && !inTrash && <MoveMenu view={view} disabled={none} onMove={(action, label) => onAction(action, { toast: `Moved to ${label}` })} />}
      {!inDrafts && <LabelMenu labels={labels} selectedItems={selectedItems} disabled={none} onToggle={onLabelToggle} />}
      {inSpam
        ? <IconButton label="Not spam" icon={ShieldCheck} disabled={none} onClick={() => onAction('notSpam', { toast: 'Moved to Inbox' })} />
        : !inDrafts && !inTrash && <IconButton label="Report spam" icon={ShieldAlert} disabled={none} onClick={() => onAction('spam', { toast: 'Reported as spam' })} />}
      {inTrash && <IconButton label="Restore" icon={Undo2} disabled={none} onClick={() => onAction('restore', { toast: 'Restored' })} />}
      {inTrash || inSpam || inDrafts
        ? <IconButton label={inDrafts ? 'Discard drafts' : 'Delete forever'} icon={XCircle} disabled={none} onClick={onDeleteForever} />
        : <IconButton label="Delete" icon={Trash2} disabled={none} onClick={() => onAction('trash', { toast: 'Moved to Trash' })} />}
    </div>
  );
}

function recipientLabel(message) {
  const [first, ...rest] = message.toAddresses;
  if (!first) return '(no recipients)';
  return `${localPart(first)}${rest.length ? ` +${rest.length}` : ''}`;
}

export function MessageRow({ message, view, checked, active, onCheck, onOpen, onStar }) {
  const unread = !message.isRead;
  const outgoing = message.folder === 'SENT' || message.folder === 'DRAFTS';
  const shown = outgoing ? { name: message.toAddresses[0] ? localPart(message.toAddresses[0]) : 'Draft', address: message.toAddresses[0] } : { name: senderName(message), address: message.fromAddress };

  return (
    <div className={`row${unread ? ' row--unread' : ''}${active ? ' row--active' : ''}${checked ? ' row--checked' : ''}`}
      role="button" tabIndex={0} onClick={() => onOpen(message)}
      onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onOpen(message); } }}>
      <input type="checkbox" className="check-box" checked={checked} onClick={(e) => e.stopPropagation()} onChange={() => onCheck(message.id)} aria-label={`Select message from ${shown.name}`} />
      <button type="button" className={`star${message.isStarred ? ' star--on' : ''}`} aria-label={message.isStarred ? 'Remove star' : 'Add star'} aria-pressed={message.isStarred}
        onClick={(e) => { e.stopPropagation(); onStar(message); }}>
        <Star size={20} fill={message.isStarred ? 'currentColor' : 'none'} />
      </button>
      <Avatar name={shown.name} address={shown.address} size={40} />
      <div className="row__body">
        <div className="row__from">
          {outgoing && <span className="row__tag">{message.folder === 'DRAFTS' ? <span className="row__draft">Draft</span> : 'To: '}</span>}
          {message.folder === 'DRAFTS' ? <span className="row__draft-to">{message.toAddresses.length ? recipientLabel(message) : ''}</span> : (outgoing ? recipientLabel(message) : senderName(message))}
          {message.labels.slice(0, 2).map((label) => (
            <span key={label.id} className="row__label" style={{ '--chip': label.color }}>{label.name}</span>
          ))}
        </div>
        <div className="row__line">
          <strong>{message.subject || '(no subject)'}</strong>
          {message.snippet && <span className="row__snippet"> — {message.snippet}</span>}
        </div>
      </div>
      <div className="row__meta">
        <time>{formatListDate(message.receivedAt)}</time>
        <span className="row__icons">
          {unread && <span className="unread-dot" title="Unread" />}
          {message.deliveryStatus === 'PENDING' && <span title="Waiting for a mail server"><Clock size={16} /></span>}
          {message.deliveryStatus === 'FAILED' && <span className="row__failed" title="Delivery failed"><AlertTriangle size={16} /></span>}
          {message.hasAttachments && <span title="Has attachment"><Paperclip size={18} /></span>}
        </span>
      </div>
    </div>
  );
}

export function ListHeader({ title, subtitle, total, page, pageSize, onPage, extra }) {
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  return (
    <div className="list-head">
      <div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      <div className="list-head__right">
        {extra}
        <span className="list-head__range">{from}–{to} of {total}</span>
        <button type="button" className="tool-btn" aria-label="Newer" disabled={page <= 1} onClick={() => onPage(page - 1)}><ChevronLeft size={20} /></button>
        <button type="button" className="tool-btn" aria-label="Older" disabled={to >= total} onClick={() => onPage(page + 1)}><ChevronRight size={20} /></button>
      </div>
    </div>
  );
}
