import { adminApi } from "../api";
import { ListState, LoadMore, PageHeader } from "../components/ui";
import { formatDateTime, usePaged } from "../lib";

const ACTION_LABELS: Record<string, string> = {
  "review.approve": "Restored a blocked message",
  "review.reject": "Kept a message blocked",
  "report.dismiss": "Dismissed reports",
  "report.remove": "Removed a reported message",
  "report.remove-and-strike": "Removed a message and added a strike",
  "user.status": "Changed a member's status",
  "strike.revoke": "Removed a strike",
  "room.update": "Edited a room",
  "room.close": "Closed a room",
  "room.reopen": "Reopened a room",
  "ad.create": "Created an ad",
  "ad.update": "Edited an ad",
  "settings.update": "Changed app settings",
  "device.ban": "Banned a device",
  "device.unban": "Unbanned a device",
  "2fa.enable": "Turned on two-factor sign-in",
  "2fa.recovery-code": "Signed in with a recovery code",
};

/** Compact, readable version of an action's details. */
function summarize(details: unknown) {
  if (!details || typeof details !== "object") return "";
  return Object.entries(details as Record<string, unknown>)
    .filter(([, value]) => value !== null && value !== undefined && value !== "")
    .map(([key, value]) => `${key}: ${typeof value === "object" ? JSON.stringify(value) : String(value)}`)
    .join(", ");
}

export function Audit() {
  const list = usePaged((cursor) => adminApi.audit(cursor), []);
  return (
    <>
      <PageHeader title="Audit log" description="Every change made in this panel, newest first." />
      <ListState loading={list.loading} error={list.error} empty={!list.items.length} emptyText="No admin actions yet." onRetry={list.reload} />
      {list.items.length ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">Admin</th>
                <th scope="col">What</th>
                <th scope="col">Details</th>
              </tr>
            </thead>
            <tbody>
              {list.items.map((entry) => (
                <tr key={entry.id}>
                  <td className="small nowrap">{formatDateTime(entry.createdAt)}</td>
                  <td>{entry.admin.name}</td>
                  <td>{ACTION_LABELS[entry.action] ?? entry.action}</td>
                  <td className="small muted details">{summarize(entry.details)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <LoadMore hasMore={list.hasMore} loading={list.loading} onClick={list.loadMore} />
    </>
  );
}
