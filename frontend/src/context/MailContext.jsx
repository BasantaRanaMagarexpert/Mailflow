import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getErrorInfo } from '../services/api.js';
import { mailService } from '../services/mailService.js';

const MailContext = createContext(null);

export function MailProvider({ children }) {
  const [summary, setSummary] = useState(null);
  const [compose, setCompose] = useState(null); // { key, init }
  const [toasts, setToasts] = useState([]);
  const [listVersion, setListVersion] = useState(0);
  const [confirmState, setConfirmState] = useState(null);
  const searchRef = useRef(null);
  const toastId = useRef(0);

  const refreshSummary = useCallback(async () => {
    try {
      setSummary(await mailService.summary());
    } catch {
      /* keep the previous numbers; the next refresh will retry */
    }
  }, []);

  useEffect(() => {
    refreshSummary();
    const timer = setInterval(refreshSummary, 30_000);
    return () => clearInterval(timer);
  }, [refreshSummary]);

  const dismissToast = useCallback((id) => setToasts((all) => all.filter((toast) => toast.id !== id)), []);

  const notify = useCallback(
    (message, { type = 'info', action } = {}) => {
      const id = ++toastId.current;
      setToasts((all) => [...all.slice(-3), { id, message, type, action }]);
      setTimeout(() => dismissToast(id), action ? 8000 : 5000);
    },
    [dismissToast],
  );

  const notifyError = useCallback((error) => notify(getErrorInfo(error).message, { type: 'error' }), [notify]);

  // Anything that changes a list (send, delete, new draft) bumps this so open lists reload.
  const reloadLists = useCallback(() => {
    setListVersion((version) => version + 1);
    refreshSummary();
  }, [refreshSummary]);

  const openCompose = useCallback((init = {}) => setCompose({ key: Date.now(), init }), []);
  const closeCompose = useCallback(() => setCompose(null), []);

  const confirm = useCallback(
    (options) => new Promise((resolve) => setConfirmState({ ...options, resolve })),
    [],
  );
  const answerConfirm = (answer) => {
    confirmState?.resolve(answer);
    setConfirmState(null);
  };

  const value = useMemo(
    () => ({
      summary, refreshSummary, compose, openCompose, closeCompose, toasts, dismissToast, notify, notifyError,
      listVersion, reloadLists, confirm, confirmState, answerConfirm, searchRef,
    }),
    // answerConfirm is stable enough: it only reads confirmState, which is in the dependency list
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [summary, compose, toasts, listVersion, confirmState, refreshSummary, openCompose, closeCompose, dismissToast, notify, notifyError, reloadLists, confirm],
  );
  return <MailContext.Provider value={value}>{children}</MailContext.Provider>;
}

export function useMail() {
  const context = useContext(MailContext);
  if (!context) throw new Error('useMail must be used inside <MailProvider>');
  return context;
}
