import { englishLanguageName, type BlockCategory, type FlagReason, type Page } from "@chatflow/shared";
import { useCallback, useEffect, useState } from "react";

/** Loads data and exposes it with loading/error state and a reload function. */
export function useResource<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    load()
      .then((result) => {
        if (!active) return;
        setData(result);
        setError(null);
      })
      .catch((err: Error) => active && setError(err.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version]);

  const reload = useCallback(() => setVersion((value) => value + 1), []);
  return { data, error, loading, reload, setData };
}

/**
 * A paged list: loads the first page, then appends pages on `loadMore`. Changing `deps`
 * (filters) starts over.
 */
export function usePaged<T>(load: (cursor: string | null) => Promise<Page<T>>, deps: unknown[]) {
  const [items, setItems] = useState<T[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    load(null)
      .then((page) => {
        if (!active) return;
        setItems(page.items);
        setNextCursor(page.nextCursor);
        setError(null);
      })
      .catch((err: Error) => active && setError(err.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version]);

  const loadMore = useCallback(async () => {
    if (!nextCursor) return;
    setLoading(true);
    try {
      const page = await load(nextCursor);
      setItems((current) => [...current, ...page.items]);
      setNextCursor(page.nextCursor);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nextCursor, ...deps]);

  const reload = useCallback(() => setVersion((value) => value + 1), []);
  return { items, hasMore: !!nextCursor, loadMore, loading, error, reload };
}

/** The current hash route ("#/reports" → "reports"). */
export function useHashRoute(fallback: string) {
  const read = () => window.location.hash.replace(/^#\/?/, "") || fallback;
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const onChange = () => setRoute(read());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return route;
}

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const dateOnly = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

export const formatDateTime = (value: string | null) => (value ? dateTime.format(new Date(value)) : "");
export const formatDate = (value: string | null) => (value ? dateOnly.format(new Date(value)) : "");

/** "3 hours ago", "2 days ago" for queue items. */
export function timeAgo(value: string) {
  const seconds = Math.round((Date.now() - new Date(value).getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  if (seconds < 60) return rtf.format(-seconds, "second");
  if (seconds < 3600) return rtf.format(-Math.round(seconds / 60), "minute");
  if (seconds < 86400) return rtf.format(-Math.round(seconds / 3600), "hour");
  return rtf.format(-Math.round(seconds / 86400), "day");
}

export const languagePair = (base: string, target: string) =>
  `${englishLanguageName(base)} → ${englishLanguageName(target)}`;

export const CATEGORY_LABELS: Record<BlockCategory | string, string> = {
  CONTACT_INFO: "Contact details",
  HARASSMENT: "Harassment",
  HATE: "Hate speech",
  SEXUAL: "Sexual content",
  VIOLENCE: "Threats or violence",
  SCAM: "Spam or scam",
  CHILD_SAFETY: "Child safety",
  OTHER: "Other",
  NEW_ACCOUNT_LINK: "Link from a new account",
  NEW_ACCOUNT_IMAGE: "Photo from a new account",
};

export const REASON_LABELS: Record<FlagReason, string> = {
  SPAM: "Spam",
  HARASSMENT: "Harassment",
  SEXUAL: "Sexual content",
  HATE: "Hate speech",
  CONTACT_INFO: "Contact details",
  SCAM: "Scam",
  OTHER: "Something else",
};

export const STATUS_LABELS = { ACTIVE: "Active", MUTED: "Muted", SUSPENDED: "Suspended", BANNED: "Banned" } as const;
