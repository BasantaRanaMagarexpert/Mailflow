import { ArrowLeft, Bell, ChevronDown, CircleHelp, LogOut, Menu, Search, Settings, ShieldCheck, SlidersHorizontal, LifeBuoy, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useMail } from '../../context/MailContext.jsx';
import { mailService } from '../../services/mailService.js';
import { formatListDate, listPathFor, parseMailPath } from '../../utils/mail.js';
import { Avatar } from './Avatar.jsx';
import { HelpDialog } from './HelpDialog.jsx';
import { Popover } from './Popover.jsx';

const SCOPES = [['', 'All mail'], ['INBOX', 'Inbox'], ['SENT', 'Sent'], ['DRAFTS', 'Drafts'], ['SPAM', 'Spam'], ['TRASH', 'Trash'], ['ARCHIVE', 'Archive']];
const EMPTY_FILTERS = { from: '', to: '', subject: '', folder: '', after: '', before: '', hasAttachment: false, unread: false };

function SearchBox() {
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const { searchRef } = useMail();
  const onSearchPage = parseMailPath(location.pathname).kind === 'search';
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [filters, setFilters] = useState(EMPTY_FILTERS);

  useEffect(() => {
    if (!onSearchPage) { setQ(''); setFilters(EMPTY_FILTERS); return; }
    setQ(params.get('q') ?? '');
    setFilters({
      from: params.get('from') ?? '', to: params.get('to') ?? '', subject: params.get('subject') ?? '',
      folder: params.get('folder') ?? '', after: params.get('after') ?? '', before: params.get('before') ?? '',
      hasAttachment: params.get('hasAttachment') === 'true', unread: params.get('unread') === 'true',
    });
  }, [onSearchPage, params]);

  function submit(event) {
    event?.preventDefault();
    const next = new URLSearchParams();
    if (q.trim()) next.set('q', q.trim());
    for (const key of ['from', 'to', 'subject', 'folder', 'after', 'before']) if (filters[key].trim()) next.set(key, filters[key].trim());
    if (filters.hasAttachment) next.set('hasAttachment', 'true');
    if (filters.unread) next.set('unread', 'true');
    setOpen(false);
    if ([...next.keys()].length === 0) return;
    navigate(`/mail/search?${next.toString()}`);
  }

  const setField = (key) => (event) => setFilters((f) => ({ ...f, [key]: event.target.type === 'checkbox' ? event.target.checked : event.target.value }));
  const active = Object.entries(filters).some(([, v]) => v && v !== '');

  return (
    <form className="search-pill" onSubmit={submit} role="search">
      <Search size={20} className="search-pill__icon" />
      <input ref={searchRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search mail" aria-label="Search mail" />
      {(q || onSearchPage) && (
        <button type="button" className="icon-btn" aria-label="Clear search" onClick={() => { setQ(''); setFilters(EMPTY_FILTERS); if (onSearchPage) navigate('/mail/inbox'); }}><X size={18} /></button>
      )}
      <div className="relative">
        <button type="button" className={`icon-btn${active ? ' icon-btn--on' : ''}`} aria-label="Search filters" aria-expanded={open} onClick={() => setOpen((v) => !v)}><SlidersHorizontal size={19} /></button>
        <Popover open={open} onClose={() => setOpen(false)} className="popover--filters" label="Search filters">
          <div className="filters">
            <label>From<input value={filters.from} onChange={setField('from')} placeholder="Name or address" /></label>
            <label>To<input value={filters.to} onChange={setField('to')} placeholder="Name or address" /></label>
            <label>Subject<input value={filters.subject} onChange={setField('subject')} /></label>
            <label>Search in
              <select value={filters.folder} onChange={setField('folder')}>{SCOPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            </label>
            <div className="filters__dates">
              <label>After<input type="date" value={filters.after} onChange={setField('after')} /></label>
              <label>Before<input type="date" value={filters.before} onChange={setField('before')} /></label>
            </div>
            <label className="check"><input type="checkbox" checked={filters.hasAttachment} onChange={setField('hasAttachment')} />Has attachment</label>
            <label className="check"><input type="checkbox" checked={filters.unread} onChange={setField('unread')} />Unread only</label>
            <div className="filters__actions">
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setFilters(EMPTY_FILTERS)}>Reset</button>
              <button type="button" className="btn btn--primary btn--sm" onClick={submit}>Search</button>
            </div>
          </div>
        </Popover>
      </div>
    </form>
  );
}

function Notifications() {
  const navigate = useNavigate();
  const { reloadLists } = useMail();
  const [data, setData] = useState({ items: [], hasNew: false });
  const [open, setOpen] = useState(false);

  const load = useCallback(() => mailService.notifications().then(setData).catch(() => {}), []);
  useEffect(() => {
    load();
    const timer = setInterval(load, 60_000);
    return () => clearInterval(timer);
  }, [load]);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next) {
      await load();
      mailService.markNotificationsSeen().then(() => setData((d) => ({ ...d, hasNew: false }))).catch(() => {});
    }
  }

  return (
    <div className="relative">
      <button type="button" className="icon-btn icon-btn--lg" aria-label={data.hasNew ? 'Notifications, new' : 'Notifications'} aria-expanded={open} onClick={toggle}>
        <Bell size={21} />{data.hasNew && <span className="bell-dot" />}
      </button>
      <Popover open={open} onClose={() => setOpen(false)} className="popover--notifications" label="Notifications">
        <h3 className="popover__title">Notifications</h3>
        {data.items.length === 0 ? (
          <p className="popover__empty">You are all caught up.</p>
        ) : (
          <ul className="notif-list">
            {data.items.map((item) => (
              <li key={item.id}>
                <button type="button" className="notif" onClick={() => { setOpen(false); navigate(`/mail/${item.folder.toLowerCase()}/${item.messageId}`); reloadLists(); }}>
                  <span className={`notif__dot notif__dot--${item.type}`} />
                  <span className="notif__text"><strong>{item.title}</strong><span>{item.detail}</span></span>
                  <time>{formatListDate(item.at)}</time>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Popover>
    </div>
  );
}

function ProfileMenu({ onHelp }) {
  const { user, can, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  async function signOut() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="relative">
      <button type="button" className="profile-btn" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen((v) => !v)}>
        <Avatar name={user.displayName} address={user.email} size={40} />
        <span className="profile-btn__name">{user.displayName}</span>
        <ChevronDown size={17} />
      </button>
      <Popover open={open} onClose={() => setOpen(false)} className="popover--profile" label="Account">
        <div className="profile-head">
          <Avatar name={user.displayName} address={user.email} size={48} />
          <div><strong>{user.displayName}</strong><span>{user.email}</span></div>
        </div>
        <div className="menu" role="menu">
          <Link role="menuitem" to="/mail/settings" onClick={() => setOpen(false)}><Settings size={18} />Account settings</Link>
          {can('dashboard.view_stats') && <Link role="menuitem" to="/admin/dashboard" onClick={() => setOpen(false)}><ShieldCheck size={18} />Admin console</Link>}
          {!can('dashboard.view_stats') && can('support.dashboard') && <Link role="menuitem" to="/support/dashboard" onClick={() => setOpen(false)}><LifeBuoy size={18} />Support dashboard</Link>}
          <button type="button" role="menuitem" onClick={() => { setOpen(false); onHelp(); }}><CircleHelp size={18} />Help</button>
          <button type="button" role="menuitem" onClick={signOut}><LogOut size={18} />Sign out</button>
        </div>
      </Popover>
    </div>
  );
}

export function TopBar({ onMenu }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [helpOpen, setHelpOpen] = useState(false);
  const parsed = parseMailPath(location.pathname);
  const inDetail = Boolean(parsed.messageId);

  return (
    <header className={`mail-top${inDetail ? ' mail-top--detail' : ''}`}>
      <button type="button" className="icon-btn icon-btn--lg mail-top__menu" onClick={onMenu} aria-label="Open menu"><Menu size={22} /></button>
      {inDetail && (
        <div className="mail-top__back">
          <button type="button" className="back-btn" aria-label="Back to list" onClick={() => navigate(`${listPathFor(parsed)}${location.search}`)}><ArrowLeft size={20} /></button>
          <strong>Email details</strong>
        </div>
      )}
      <SearchBox />
      <div className="mail-top__right">
        <button type="button" className="icon-btn icon-btn--lg" aria-label="Help" onClick={() => setHelpOpen(true)}><CircleHelp size={21} /></button>
        <Notifications />
        <ProfileMenu onHelp={() => setHelpOpen(true)} />
      </div>
      {helpOpen && <HelpDialog onClose={() => setHelpOpen(false)} />}
    </header>
  );
}
