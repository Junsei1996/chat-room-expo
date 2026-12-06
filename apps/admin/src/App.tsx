import { useEffect, useState } from "react";

import { adminApi, loadSession, saveSession, setSessionEndedHandler, type Session } from "./api";
import { ToastProvider } from "./components/ui";
import { useHashRoute, useResource } from "./lib";
import { Ads } from "./pages/Ads";
import { Audit } from "./pages/Audit";
import { Login } from "./pages/Login";
import { Overview } from "./pages/Overview";
import { Reports } from "./pages/Reports";
import { Reviews } from "./pages/Reviews";
import { Rooms } from "./pages/Rooms";
import { Settings } from "./pages/Settings";
import { Users } from "./pages/Users";

export function App() {
  const [session, setSession] = useState<Session | null>(loadSession);

  useEffect(() => {
    // Any request that finds the session expired or no longer admin signs out.
    setSessionEndedHandler(() => {
      saveSession(null);
      setSession(null);
    });
    return () => setSessionEndedHandler(null);
  }, []);

  return (
    <ToastProvider>
      {session ? (
        <Shell
          session={session}
          onSignOut={() => {
            saveSession(null);
            setSession(null);
          }}
        />
      ) : (
        <Login
          onSignedIn={(next) => {
            saveSession(next);
            setSession(next);
          }}
        />
      )}
    </ToastProvider>
  );
}

const NAV = [
  { route: "overview", label: "Overview" },
  { route: "reviews", label: "Reviews" },
  { route: "reports", label: "Reports" },
  { route: "users", label: "Users" },
  { route: "rooms", label: "Rooms" },
  { route: "ads", label: "Ads" },
  { route: "settings", label: "Settings" },
  { route: "audit", label: "Audit log" },
] as const;

function Shell({ session, onSignOut }: { session: Session; onSignOut: () => void }) {
  const route = useHashRoute("overview");
  // Queue counts for the sidebar, refreshed after decisions and every minute.
  const overview = useResource(() => adminApi.overview(), []);
  const settings = useResource(() => adminApi.settings(), []);
  const { reload } = overview;

  useEffect(() => {
    const timer = setInterval(reload, 60_000);
    return () => clearInterval(timer);
  }, [reload]);

  const counts: Partial<Record<string, number>> = {
    reviews: overview.data?.pendingReviews,
    reports: overview.data?.openReports,
  };

  const page = (() => {
    switch (route) {
      case "reviews":
        return <Reviews onChange={reload} />;
      case "reports":
        return <Reports onChange={reload} />;
      case "users":
        return <Users />;
      case "rooms":
        return <Rooms />;
      case "ads":
        return <Ads adsOn={settings.data?.showAds ?? null} />;
      case "settings":
        return (
          <Settings
            onSaved={() => {
              settings.reload();
              reload();
            }}
          />
        );
      case "audit":
        return <Audit />;
      default:
        return <Overview overview={overview.data} error={overview.error} onRetry={reload} />;
    }
  })();

  return (
    <div className="shell">
      <nav className="sidebar" aria-label="Admin sections">
        <p className="brand">
          ChatFlow <span>admin</span>
        </p>
        <ul>
          {NAV.map((item) => {
            const count = counts[item.route];
            return (
              <li key={item.route}>
                <a href={`#/${item.route}`} aria-current={route === item.route ? "page" : undefined}>
                  {item.label}
                  {count ? (
                    <span className="count" aria-label={`${count} waiting`}>
                      {count}
                    </span>
                  ) : null}
                </a>
              </li>
            );
          })}
        </ul>
        <div className="account">
          <p>{session.user.name}</p>
          <button type="button" className="link" onClick={onSignOut}>
            Sign out
          </button>
        </div>
      </nav>
      <main className="content">{page}</main>
    </div>
  );
}
