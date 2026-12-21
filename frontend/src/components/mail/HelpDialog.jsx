import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';

export function HelpDialog({ onClose }) {
  const ref = useRef(null);
  const { publicConfig } = useAuth();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog ref={ref} className="dialog" aria-labelledby="help-title" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <div className="dialog__head">
        <h2 id="help-title">Help</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><X size={20} /></button>
      </div>
      <div className="dialog__body help">
        <h3>Sending mail</h3>
        <p>
          Messages to other @{publicConfig.mailDomain} addresses arrive straight away. Messages to other providers
          (Gmail, Outlook, Yahoo) stay in Sent marked “waiting” until your administrator connects a mail server.
          If an address does not exist you get a delivery-failure message in your inbox.
        </p>
        <h3>Organising</h3>
        <p>Star important messages, archive what you are done with, and use labels (the + next to Labels) to group mail. Deleted mail stays in Trash until you empty it, and you can restore it from there.</p>
        <h3>Searching</h3>
        <p>Type in the search bar, or open the filter button to search by sender, recipient, subject, date or attachments.</p>
        <h3>Attachments</h3>
        <p>You can attach up to 10 files per message. Programs and scripts (such as .exe or .bat files) are not allowed.</p>
        <h3>Keyboard shortcuts</h3>
        <dl className="shortcuts">
          <div><dt><kbd>c</kbd></dt><dd>Write a new message</dd></div>
          <div><dt><kbd>/</kbd></dt><dd>Search</dd></div>
          <div><dt><kbd>Esc</kbd></dt><dd>Close menus and dialogs</dd></div>
        </dl>
        <p className="muted small">Account problems? Ask your MailFlow administrator or the support team.</p>
      </div>
    </dialog>
  );
}
