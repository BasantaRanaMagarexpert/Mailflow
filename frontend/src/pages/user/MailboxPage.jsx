import { AlertCircle, Inbox } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ListHeader, ListToolbar, MessageRow } from '../../components/mail/MessageList.jsx';
import { DetailSkeleton, EmptyPreview, MessageView } from '../../components/mail/MessageView.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useMail } from '../../context/MailContext.jsx';
import { getErrorInfo } from '../../services/api.js';
import { mailService } from '../../services/mailService.js';
import { FOLDER_ROUTES, FOLDER_TITLES, buildForward, buildReply } from '../../utils/mail.js';

const PAGE_SIZE = 50;
const FLAGS = {
  markRead: { isRead: true }, markUnread: { isRead: false }, star: { isStarred: true }, unstar: { isStarred: false },
};
const SEARCH_KEYS = ['q', 'from', 'to', 'subject', 'folder', 'hasAttachment', 'unread', 'after', 'before'];

const draftInit = (message) => ({
  draftId: message.id, to: message.toAddresses, cc: message.ccAddresses, bcc: message.bccAddresses,
  subject: message.subject, html: message.html, attachments: message.attachments,
});

const EMPTY_TEXT = {
  INBOX: 'Your inbox is empty.', STARRED: 'No starred messages. Click the star on a message to keep it here.',
  SENT: 'You have not sent any messages yet.', DRAFTS: 'No drafts.', SPAM: 'No spam. Nice.',
  TRASH: 'Trash is empty.', ARCHIVE: 'Nothing archived yet.', ALL: 'No messages match your search.', LABEL: 'No messages have this label yet.',
};

export function MailboxPage({ mode }) {
  const params = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { summary, listVersion, reloadLists, refreshSummary, notify, notifyError, confirm, openCompose } = useMail();

  const folderKey = mode === 'folder' ? FOLDER_ROUTES[params.folder] : null;
  const view = mode === 'search' ? 'ALL' : mode === 'label' ? 'LABEL' : folderKey;
  const label = mode === 'label' ? summary?.labels.find((l) => l.id === params.labelId) : null;
  const title = mode === 'search' ? 'Search results' : mode === 'label' ? label?.name ?? 'Label' : FOLDER_TITLES[view];
  const subtitle = mode === 'search' ? 'Messages matching your search' : mode === 'label' ? 'Labelled messages' : `${title} messages`;
  const basePath = mode === 'search' ? '/mail/search' : mode === 'label' ? `/mail/label/${params.labelId}` : `/mail/${params.folder}`;
  const keepSearch = mode === 'search' ? location.search : '';
  const messageId = params.messageId;

  const viewKey = `${view}|${params.labelId ?? ''}|${mode === 'search' ? searchParams.toString() : ''}`;
  const [pageState, setPageState] = useState({ key: viewKey, page: 1 });
  const page = pageState.key === viewKey ? pageState.page : 1;
  const setPage = (next) => setPageState({ key: viewKey, page: next });

  const listParams = useMemo(() => {
    if (!view) return null;
    const p = { view, page, pageSize: PAGE_SIZE };
    if (view === 'LABEL') p.labelId = params.labelId;
    if (mode === 'search') for (const key of SEARCH_KEYS) if (searchParams.get(key)) p[key] = searchParams.get(key);
    return p;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewKey, page]);

  // ---------- list ----------
  const [list, setList] = useState({ items: [], total: 0 });
  const [status, setStatus] = useState({ loading: true, refreshing: false, error: null });
  const [selected, setSelected] = useState(() => new Set());
  const requestId = useRef(0);

  useEffect(() => {
    setList({ items: [], total: 0 });
    setSelected(new Set());
    setStatus({ loading: true, refreshing: false, error: null });
  }, [viewKey]);

  const load = useCallback(
    async ({ silent = false } = {}) => {
      if (!listParams) return;
      const id = ++requestId.current;
      if (!silent) setStatus((s) => ({ ...s, refreshing: true }));
      try {
        const data = await mailService.list(listParams);
        if (id !== requestId.current) return;
        setList({ items: data.items, total: data.total });
        setSelected((prev) => new Set([...prev].filter((sel) => data.items.some((m) => m.id === sel))));
        setStatus({ loading: false, refreshing: false, error: null });
      } catch (error) {
        if (id !== requestId.current) return;
        setStatus({ loading: false, refreshing: false, error: getErrorInfo(error).message });
      }
    },
    [listParams],
  );

  useEffect(() => { load(); }, [load, listVersion]);
  useEffect(() => {
    if (page !== 1) return undefined;
    const timer = setInterval(() => load({ silent: true }), 30_000);
    return () => clearInterval(timer);
  }, [load, page]);

  const patchItems = (ids, patch) =>
    setList((l) => ({ ...l, items: l.items.map((m) => (ids.includes(m.id) ? { ...m, ...(typeof patch === 'function' ? patch(m) : patch) } : m)) }));

  // ---------- open message ----------
  const [detail, setDetail] = useState(null);
  const [detailError, setDetailError] = useState(null);

  useEffect(() => {
    setDetail(null);
    setDetailError(null);
    if (!messageId) return undefined;
    let cancelled = false;
    mailService
      .get(messageId)
      .then(async (message) => {
        if (cancelled) return;
        if (message.folder === 'DRAFTS') {
          openCompose(draftInit(message));
          navigate(`${basePath}${keepSearch}`, { replace: true });
          return;
        }
        setDetail(message);
        if (!message.isRead) {
          await mailService.bulk([message.id], 'markRead').catch(() => {});
          if (cancelled) return;
          setDetail((d) => d && { ...d, isRead: true });
          patchItems([message.id], { isRead: true });
          refreshSummary();
        }
      })
      .catch((error) => !cancelled && setDetailError(getErrorInfo(error).message));
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messageId]);

  const leaveDetail = () => navigate(`${basePath}${keepSearch}`, { replace: true });

  // ---------- actions ----------
  async function applyAction(ids, action, opts = {}) {
    if (opts.confirm) {
      const ok = await confirm({
        title: view === 'DRAFTS' ? 'Discard drafts?' : 'Delete forever?',
        message: view === 'DRAFTS' ? 'The selected drafts will be discarded. This cannot be undone.' : 'The selected messages will be permanently deleted. This cannot be undone.',
        confirmLabel: view === 'DRAFTS' ? 'Discard' : 'Delete forever',
        danger: true,
      });
      if (!ok) return;
    }
    try {
      await mailService.bulk(ids, action);
    } catch (error) {
      notifyError(error);
      return;
    }

    if (FLAGS[action]) {
      patchItems(ids, FLAGS[action]);
      setDetail((d) => (d && ids.includes(d.id) ? { ...d, ...FLAGS[action] } : d));
      refreshSummary();
      if (opts.toast) notify(opts.toast);
      if (opts.leave) leaveDetail();
      return;
    }

    if (messageId && ids.includes(messageId)) leaveDetail();
    setSelected(new Set());
    reloadLists();
    if (!opts.toast) return;
    const inverse = action === 'trash' ? 'restore' : (action === 'archive' || action === 'spam') && view === 'INBOX' ? 'moveToInbox' : null;
    notify(opts.toast, {
      action: inverse && {
        label: 'Undo',
        run: () => mailService.bulk(ids, inverse).then(reloadLists).catch(notifyError),
      },
    });
  }

  async function applyLabel(ids, target, add) {
    try {
      await mailService.bulk(ids, add ? 'addLabel' : 'removeLabel', { labelId: target.id });
    } catch (error) {
      notifyError(error);
      return;
    }
    const chip = { id: target.id, name: target.name, color: target.color };
    const update = (labels) => (add ? (labels.some((l) => l.id === chip.id) ? labels : [...labels, chip]) : labels.filter((l) => l.id !== chip.id));
    patchItems(ids, (m) => ({ labels: update(m.labels) }));
    setDetail((d) => (d && ids.includes(d.id) ? { ...d, labels: update(d.labels) } : d));
    refreshSummary();
    notify(add ? `Labelled “${target.name}”` : `Removed “${target.name}”`);
  }

  async function emptyTrash() {
    const ok = await confirm({ title: 'Empty Trash?', message: 'All messages in Trash will be permanently deleted. This cannot be undone.', confirmLabel: 'Empty Trash', danger: true });
    if (!ok) return;
    try {
      await mailService.emptyTrash();
      reloadLists();
      notify('Trash emptied');
    } catch (error) {
      notifyError(error);
    }
  }

  async function openRow(message) {
    if (message.folder === 'DRAFTS') {
      try { openCompose(draftInit(await mailService.get(message.id))); } catch (error) { notifyError(error); }
      return;
    }
    navigate({ pathname: `${basePath}/${message.id}`, search: keepSearch });
  }

  const toggleOne = (id) => setSelected((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const allChecked = list.items.length > 0 && list.items.every((m) => selected.has(m.id));
  const toggleAll = () => setSelected(allChecked ? new Set() : new Set(list.items.map((m) => m.id)));
  const selectedItems = list.items.filter((m) => selected.has(m.id));
  const selectedIds = [...selected];

  if (mode === 'folder' && !folderKey) return <Navigate to="/mail/inbox" replace />;

  const labels = summary?.labels ?? [];
  const reply = (all) => openCompose(buildReply(detail, { all, me: user.email, signature: user.signature }));
  const forward = () => openCompose(buildForward(detail, { signature: user.signature }));

  return (
    <div className={`split ${messageId ? 'split--detail' : 'split--list'}`}>
      <section className="panel panel--list" aria-label={title}>
        <ListHeader
          title={title} subtitle={subtitle} total={list.total} page={page} pageSize={PAGE_SIZE} onPage={setPage}
          extra={view === 'TRASH' && list.total > 0 ? <button type="button" className="text-btn text-btn--danger" onClick={emptyTrash}>Empty Trash</button> : null}
        />
        <ListToolbar
          view={view} selectedItems={selectedItems} allChecked={allChecked} someChecked={selected.size > 0} onToggleAll={toggleAll}
          labels={labels} refreshing={status.refreshing} onRefresh={() => load()}
          onAction={(action, opts) => applyAction(selectedIds, action, opts)}
          onLabelToggle={(target, add) => applyLabel(selectedIds, target, add)}
          onDeleteForever={() => applyAction(selectedIds, 'deleteForever', { confirm: true })}
        />
        <div className="list-scroll">
          {status.error && <div className="alert alert--error list-alert" role="alert"><AlertCircle size={18} /><span>{status.error}</span></div>}
          {status.loading && !status.error && Array.from({ length: 6 }, (_, i) => <div key={i} className="row row--skeleton"><div className="skeleton skeleton--row" /></div>)}
          {!status.loading && !status.error && list.items.length === 0 && (
            <div className="list-empty"><Inbox size={40} strokeWidth={1.4} /><p>{EMPTY_TEXT[view]}</p></div>
          )}
          {list.items.map((message) => (
            <MessageRow key={message.id} message={message} view={view} checked={selected.has(message.id)} active={message.id === messageId}
              onCheck={toggleOne} onOpen={openRow} onStar={(m) => applyAction([m.id], m.isStarred ? 'unstar' : 'star')} />
          ))}
        </div>
      </section>

      <section className="panel panel--preview" aria-label="Message">
        {!messageId && <EmptyPreview />}
        {messageId && detailError && (
          <div className="empty-preview"><AlertCircle size={40} strokeWidth={1.4} /><h2>Could not open this message</h2><p>{detailError}</p>
            <button type="button" className="btn btn--ghost" onClick={leaveDetail}>Back to list</button></div>
        )}
        {messageId && !detailError && !detail && <DetailSkeleton />}
        {detail && (
          <MessageView
            key={detail.id} message={detail} labels={labels} me={user.email}
            onReply={() => reply(false)} onReplyAll={() => reply(true)} onForward={forward}
            onAction={(action, opts) => applyAction([detail.id], action, opts)}
            onLabelToggle={(target, add) => applyLabel([detail.id], target, add)}
          />
        )}
      </section>
    </div>
  );
}
