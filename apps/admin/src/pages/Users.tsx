import { englishLanguageName, type AccountStatus, type StatusChangeInput } from "@chatflow/shared";
import { useState } from "react";

import { adminApi, loadSession } from "../api";
import { ListState, LoadMore, PageHeader, StatusBadge, useAction } from "../components/ui";
import { CATEGORY_LABELS, STATUS_LABELS, formatDate, formatDateTime, usePaged, useResource } from "../lib";

/** Restriction presets: what moderators actually reach for. */
const ACTIONS: { label: string; input: StatusChangeInput; danger?: boolean; confirm?: string }[] = [
  { label: "Mute for 24 hours", input: { status: "MUTED", hours: 24 } },
  { label: "Suspend for 7 days", input: { status: "SUSPENDED", hours: 24 * 7 }, danger: true },
  { label: "Suspend until reviewed", input: { status: "SUSPENDED", hours: null }, danger: true },
  {
    label: "Ban",
    input: { status: "BANNED", hours: null },
    danger: true,
    confirm: "Ban this account? They're signed out everywhere and can't sign in again.",
  },
];

export function Users() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<AccountStatus | "">("");
  const [query, setQuery] = useState({ search: "", status: "" });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const list = usePaged((cursor) => adminApi.users(query.search, query.status, cursor), [query]);

  return (
    <>
      <PageHeader title="Users" description="Find members, check their history, and mute, suspend or ban them." />
      <form
        className="filters"
        onSubmit={(event) => {
          event.preventDefault();
          setQuery({ search: search.trim(), status });
        }}
      >
        <label>
          Name or email
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <label>
          Status
          <select value={status} onChange={(e) => setStatus(e.target.value as AccountStatus | "")}>
            <option value="">Any</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="button">
          Search
        </button>
      </form>

      <div className="split">
        <div className="table-wrap">
          <ListState
            loading={list.loading}
            error={list.error}
            empty={!list.items.length}
            emptyText="No members match."
            onRetry={list.reload}
          />
          {list.items.length ? (
            <table>
              <thead>
                <tr>
                  <th scope="col">Member</th>
                  <th scope="col">Status</th>
                  <th scope="col" className="num">
                    Strikes
                  </th>
                  <th scope="col">Joined</th>
                </tr>
              </thead>
              <tbody>
                {list.items.map((user) => (
                  <tr key={user.id} aria-selected={user.id === selectedId}>
                    <td>
                      <button type="button" className="link" onClick={() => setSelectedId(user.id)}>
                        {user.name}
                      </button>
                      <div className="muted small">
                        {user.email}
                        {user.role === "ADMIN" ? " (admin)" : ""}
                      </div>
                    </td>
                    <td>
                      <StatusBadge status={user.status} />
                    </td>
                    <td className="num">{user.activeStrikes}</td>
                    <td>{formatDate(user.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
          <LoadMore hasMore={list.hasMore} loading={list.loading} onClick={list.loadMore} />
        </div>
        {selectedId ? (
          <UserPanel
            key={selectedId}
            id={selectedId}
            onClose={() => setSelectedId(null)}
            onChanged={list.reload}
            onOpenUser={setSelectedId}
          />
        ) : null}
      </div>
    </>
  );
}

const PLATFORM_LABELS: Record<string, string> = { ios: "iPhone or iPad", android: "Android", web: "Web browser" };

function UserPanel({
  id,
  onClose,
  onChanged,
  onOpenUser,
}: {
  id: string;
  onClose: () => void;
  onChanged: () => void;
  onOpenUser: (id: string) => void;
}) {
  const detail = useResource(() => adminApi.user(id), [id]);
  const { busy, run } = useAction();
  const [note, setNote] = useState("");
  const user = detail.data;
  const self = loadSession()?.user.id === id;

  const refresh = () => {
    detail.reload();
    onChanged();
  };

  const setStatus = (label: string, input: StatusChangeInput, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    run(label, () => adminApi.setUserStatus(id, { ...input, note: note || undefined }), `${user?.name}: ${label.toLowerCase()}`, refresh);
  };

  return (
    <aside className="panel" aria-label="Member details">
      <div className="panel-head">
        <h2>{user?.name ?? "Member"}</h2>
        <button type="button" className="button" onClick={onClose}>
          Close
        </button>
      </div>
      <ListState loading={detail.loading} error={detail.error} empty={!user} emptyText="" onRetry={detail.reload} />
      {user ? (
        <>
          <dl className="facts">
            <dt>Email</dt>
            <dd>{user.email}</dd>
            <dt>Status</dt>
            <dd>
              <StatusBadge status={user.status} />
              {user.statusUntil ? <span className="muted"> until {formatDateTime(user.statusUntil)}</span> : null}
            </dd>
            <dt>Speaks</dt>
            <dd>{user.nativeLanguages.map(englishLanguageName).join(", ") || "Not set"}</dd>
            <dt>Learning</dt>
            <dd>{user.learningLanguages.map(englishLanguageName).join(", ") || "Not set"}</dd>
            <dt>Messages</dt>
            <dd>
              {user.stats.messages} sent, {user.stats.blockedMessages} blocked
            </dd>
            <dt>Reports</dt>
            <dd>
              {user.stats.reportsAgainst} against them, {user.stats.reportsMade} made by them
            </dd>
            <dt>Their reports</dt>
            <dd>
              {user.stats.reportsUpheld} upheld, {user.stats.reportsDismissed} dismissed
              {user.stats.reportWeight < 1 ? (
                <span className="muted">
                  {" "}
                  ·{" "}
                  {user.stats.reportWeight === 0
                    ? "no longer counts toward auto-hiding (mostly dismissed)"
                    : "counts half toward auto-hiding (often dismissed)"}
                </span>
              ) : null}
            </dd>
          </dl>

          {self || user.role === "ADMIN" ? (
            <p className="muted">
              {self ? "You can't restrict your own account." : "Admins can't be restricted. Remove the admin role first."}
            </p>
          ) : (
            <section className="panel-section">
              <h3>Restrict or restore</h3>
              <label className="note">
                Reason (saved in the audit log)
                <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
              </label>
              <div className="case-actions">
                {ACTIONS.map((action) => (
                  <button
                    key={action.label}
                    type="button"
                    className={`button${action.danger ? " button-danger" : ""}`}
                    disabled={!!busy}
                    onClick={() => setStatus(action.label, action.input, action.confirm)}
                  >
                    {action.label}
                  </button>
                ))}
                {user.status !== "ACTIVE" ? (
                  <button
                    type="button"
                    className="button button-primary"
                    disabled={!!busy}
                    onClick={() => setStatus("Restore", { status: "ACTIVE", hours: null })}
                  >
                    Restore
                  </button>
                ) : null}
              </div>
            </section>
          )}

          <section className="panel-section">
            <h3>Strikes</h3>
            {user.strikes.length === 0 ? <p className="muted">No strikes.</p> : null}
            <ul className="strikes">
              {user.strikes.map((strike) => {
                const expired = new Date(strike.expiresAt) < new Date();
                return (
                  <li key={strike.id} className={strike.revokedAt || expired ? "inactive" : undefined}>
                    <div>
                      <strong>{CATEGORY_LABELS[strike.category] ?? strike.category}</strong>
                      {strike.weight > 1 ? ` (counts ${strike.weight})` : ""}
                      <div className="muted small">
                        {formatDate(strike.createdAt)}.{" "}
                        {strike.revokedAt
                          ? `Removed ${formatDate(strike.revokedAt)}.`
                          : expired
                            ? "Expired."
                            : `Expires ${formatDate(strike.expiresAt)}.`}
                      </div>
                      {strike.message?.content ? (
                        <q className="small" dir="auto">
                          {strike.message.content}
                        </q>
                      ) : null}
                    </div>
                    {!strike.revokedAt && !expired ? (
                      <button
                        type="button"
                        className="button"
                        disabled={!!busy}
                        onClick={() => run(strike.id, () => adminApi.revokeStrike(strike.id), "Strike removed", refresh)}
                      >
                        Remove strike
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="panel-section">
            <h3>Devices</h3>
            <p className="muted small">
              App installs this member signed in from. A banned device can't sign in, create accounts or use the app,
              whichever account it uses. Reinstalling on Android keeps the same device; on iPhone it may not.
            </p>
            {user.devices.length === 0 ? <p className="muted">No devices recorded yet.</p> : null}
            <ul className="strikes">
              {user.devices.map((device) => (
                <li key={device.id} className={device.bannedAt ? "inactive" : undefined}>
                  <div>
                    <strong>{device.platform ? PLATFORM_LABELS[device.platform] : "Unknown device"}</strong>
                    <span className="muted small"> · {device.id.slice(0, 8)}</span>
                    <div className="muted small">
                      First seen {formatDate(device.firstSeen)}, last seen {formatDate(device.lastSeen)}.
                      {device.bannedAt
                        ? ` Banned ${formatDate(device.bannedAt)}${device.banReason ? `: ${device.banReason}` : ""}.`
                        : ""}
                    </div>
                    {device.otherAccounts.length ? (
                      <div className="small">
                        Also used by{" "}
                        {device.otherAccounts.map((other, index) => (
                          <span key={other.id}>
                            {index > 0 ? ", " : ""}
                            <button type="button" className="link" onClick={() => onOpenUser(other.id)}>
                              {other.name}
                            </button>
                            {other.status !== "ACTIVE" ? <span className="muted"> ({other.status.toLowerCase()})</span> : null}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                  {self || user.role === "ADMIN" ? null : (
                    <button
                      type="button"
                      className={`button${device.bannedAt ? "" : " button-danger"}`}
                      disabled={!!busy}
                      onClick={() => {
                        if (
                          !device.bannedAt &&
                          !window.confirm(
                            "Ban this device? Every account on it is signed out and can't sign in from it again. The reason field above is saved with the ban.",
                          )
                        ) {
                          return;
                        }
                        run(
                          device.id,
                          () => adminApi.setDeviceBanned(device.id, !device.bannedAt, note || undefined),
                          device.bannedAt ? "Device unbanned" : "Device banned",
                          refresh,
                        );
                      }}
                    >
                      {device.bannedAt ? "Unban device" : "Ban device"}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : null}
    </aside>
  );
}

