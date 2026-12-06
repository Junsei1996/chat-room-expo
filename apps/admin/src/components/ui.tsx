import type { AccountStatus } from "@chatflow/shared";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";

import { STATUS_LABELS } from "../lib";

/**
 * A message drawn the way members saw it in the room: the queue's one bold element.
 * `blocked` draws the dashed outline the mobile app uses for blocked and hidden messages.
 */
export function Bubble({
  sender,
  content,
  imageUrl,
  blocked = false,
}: {
  sender: string;
  content: string | null;
  imageUrl: string | null;
  blocked?: boolean;
}) {
  return (
    <figure className={`bubble${blocked ? " bubble-blocked" : ""}`}>
      <figcaption className="bubble-sender">{sender}</figcaption>
      {imageUrl ? <img className="bubble-image" src={imageUrl} alt={`Photo sent by ${sender}`} /> : null}
      {content ? (
        <p className="bubble-text" dir="auto">
          {content}
        </p>
      ) : null}
    </figure>
  );
}

export function StatusBadge({ status }: { status: AccountStatus }) {
  return <span className={`badge badge-${status.toLowerCase()}`}>{STATUS_LABELS[status]}</span>;
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <header className="page-header">
      <div>
        <h1>{title}</h1>
        {description ? <p className="muted">{description}</p> : null}
      </div>
      {actions ? <div className="page-actions">{actions}</div> : null}
    </header>
  );
}

/** Loading, error and empty states for a list, so pages don't repeat them. */
export function ListState({
  loading,
  error,
  empty,
  emptyText,
  onRetry,
}: {
  loading: boolean;
  error: string | null;
  empty: boolean;
  emptyText: string;
  onRetry: () => void;
}) {
  if (error) {
    return (
      <div className="notice notice-error" role="alert">
        <p>Couldn&apos;t load this list: {error}</p>
        <button type="button" className="button" onClick={onRetry}>
          Try again
        </button>
      </div>
    );
  }
  if (loading && empty) return <p className="muted">Loading…</p>;
  if (empty) return <p className="empty">{emptyText}</p>;
  return null;
}

type Toast = { id: number; text: string; tone: "ok" | "error" };
const ToastContext = createContext<(text: string, tone?: Toast["tone"]) => void>(() => {});

/** Short confirmations ("Message restored") and errors, announced to screen readers. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(0);
  const show = useCallback((text: string, tone: Toast["tone"] = "ok") => {
    const id = ++nextId.current;
    setToasts((current) => [...current, { id, text, tone }]);
    setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), 4000);
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toasts" aria-live="polite">
        {toasts.map((toast) => (
          <div key={toast.id} className={`toast toast-${toast.tone}`}>
            {toast.text}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

/** Runs an admin action with a busy flag, a toast on success, and the error on failure. */
export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const run = useCallback(
    async (key: string, action: () => Promise<unknown>, success: string, after?: () => void) => {
      setBusy(key);
      try {
        await action();
        toast(success);
        after?.();
      } catch (error) {
        toast((error as Error).message, "error");
      } finally {
        setBusy(null);
      }
    },
    [toast],
  );
  return { busy, run };
}

/** "Load more" under a paged list. */
export function LoadMore({ hasMore, loading, onClick }: { hasMore: boolean; loading: boolean; onClick: () => void }) {
  if (!hasMore) return null;
  return (
    <div className="load-more">
      <button type="button" className="button" disabled={loading} onClick={onClick}>
        {loading ? "Loading…" : "Load more"}
      </button>
    </div>
  );
}
