import { LANGUAGES, type AppMetadata } from "@chatflow/shared";
import { useEffect, useState } from "react";

import { API_URL, getHealth, getMetadata } from "./api";

type Status = { state: "loading" } | { state: "ok"; meta: AppMetadata } | { state: "error"; message: string };

/**
 * Placeholder home for the admin panel: confirms the api is reachable and shows the
 * live app settings. Phase 5 adds sign-in, review and report queues, users, rooms, ads and settings.
 */
export function App() {
  const [status, setStatus] = useState<Status>({ state: "loading" });

  useEffect(() => {
    Promise.all([getHealth(), getMetadata()])
      .then(([, meta]) => setStatus({ state: "ok", meta }))
      .catch((error: Error) => setStatus({ state: "error", message: error.message }));
  }, []);

  return (
    <main className="page">
      <header>
        <p className="eyebrow">ChatFlow</p>
        <h1>Admin panel</h1>
        <p className="muted">
          Moderation, ads and app settings. Connected to <code>{API_URL}</code>.
        </p>
      </header>

      <section className="card" aria-live="polite">
        <h2>API</h2>
        {status.state === "loading" ? <p className="muted">Checking…</p> : null}
        {status.state === "error" ? (
          <p className="error">Can&apos;t reach the api: {status.message}. Is it running (`npm run api`)?</p>
        ) : null}
        {status.state === "ok" ? (
          <dl>
            <dt>Status</dt>
            <dd className="ok">Online</dd>
            <dt>Ads</dt>
            <dd>{status.meta.showAds ? `On (${status.meta.ads.length} live)` : "Off"}</dd>
            <dt>Maintenance</dt>
            <dd>{status.meta.maintenance.enabled ? "On" : "Off"}</dd>
            <dt>Minimum app version</dt>
            <dd>{status.meta.minSupportedVersion}</dd>
            <dt>Supported languages</dt>
            <dd>{LANGUAGES.length}</dd>
          </dl>
        ) : null}
      </section>
    </main>
  );
}
