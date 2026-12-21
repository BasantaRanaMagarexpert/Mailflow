import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { ComposeWindow } from '../components/mail/ComposeWindow.jsx';
import { ConfirmHost } from '../components/mail/ConfirmDialog.jsx';
import { Sidebar } from '../components/mail/Sidebar.jsx';
import { Toasts } from '../components/mail/Toasts.jsx';
import { TopBar } from '../components/mail/TopBar.jsx';
import { MailProvider, useMail } from '../context/MailContext.jsx';

function MailShell() {
  const [navOpen, setNavOpen] = useState(false);
  const { compose, openCompose, searchRef } = useMail();

  useEffect(() => {
    function onKey(event) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target.closest?.('input, textarea, select, [contenteditable="true"], dialog')) return;
      if (event.key === 'c') { event.preventDefault(); openCompose(); }
      if (event.key === '/') { event.preventDefault(); searchRef.current?.focus(); }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [openCompose, searchRef]);

  return (
    <div className={`mail-app${navOpen ? ' is-nav-open' : ''}`}>
      <Sidebar onNavigate={() => setNavOpen(false)} />
      {navOpen && <div className="mail-scrim" onClick={() => setNavOpen(false)} aria-hidden="true" />}
      <div className="mail-col">
        <TopBar onMenu={() => setNavOpen(true)} />
        <main className="mail-main"><Outlet /></main>
      </div>
      {compose && <ComposeWindow key={compose.key} init={compose.init} />}
      <Toasts />
      <ConfirmHost />
    </div>
  );
}

export function MailLayout() {
  return (
    <MailProvider>
      <MailShell />
    </MailProvider>
  );
}
