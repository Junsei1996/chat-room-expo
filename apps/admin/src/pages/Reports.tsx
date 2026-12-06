import type { AdminReport, ReportDecision } from "@chatflow/shared";

import { adminApi } from "../api";
import { Bubble, ListState, LoadMore, PageHeader, StatusBadge, useAction } from "../components/ui";
import { REASON_LABELS, formatDateTime, timeAgo, usePaged } from "../lib";

const DECISION_MESSAGES: Record<ReportDecision, string> = {
  dismiss: "Reports dismissed; the message is visible again",
  remove: "Message removed",
  "remove-and-strike": "Message removed and the sender got a strike",
};

/** Messages members reported, most-reported first. */
export function Reports({ onChange }: { onChange: () => void }) {
  const { items: data, error, loading, reload, hasMore, loadMore } = usePaged((cursor) => adminApi.reports(cursor), []);
  const { busy, run } = useAction();

  const decide = (report: AdminReport, decision: ReportDecision) =>
    run(report.message.id + decision, () => adminApi.decideReport(report.message.id, decision), DECISION_MESSAGES[decision], () => {
      reload();
      onChange();
    });

  return (
    <>
      <PageHeader
        title="Reports"
        description="Messages reported by members. Three reports hide a message automatically until you decide."
      />
      <ListState loading={loading} error={error} empty={!data.length} emptyText="No open reports." onRetry={reload} />

      <ol className="cases">
        {data.map((report) => {
          const { message } = report;
          const hidden = message.status === "HIDDEN";
          return (
            <li key={message.id} className="case">
              <Bubble sender={message.sender.name} content={message.content} imageUrl={message.imageUrl} blocked={hidden} />
              <div className="case-body">
                <p className="case-title">
                  <strong>
                    {report.flags.length} {report.flags.length === 1 ? "report" : "reports"}
                  </strong>{" "}
                  {hidden ? "and hidden from the room" : "and still visible"}
                </p>
                <ul className="flags">
                  {report.flags.map((flag) => (
                    <li key={flag.id}>
                      <strong>{REASON_LABELS[flag.reason]}</strong> from {flag.reporter.name}{" "}
                      <span className="muted" title={formatDateTime(flag.createdAt)}>
                        {timeAgo(flag.createdAt)}
                      </span>
                      {flag.note ? <q>{flag.note}</q> : null}
                    </li>
                  ))}
                </ul>
                <dl className="facts">
                  <dt>Sender</dt>
                  <dd>
                    {message.sender.name} <span className="muted">{message.sender.email}</span>{" "}
                    <StatusBadge status={message.sender.status} />
                  </dd>
                  <dt>Room</dt>
                  <dd>{message.room.name}</dd>
                  <dt>Sent</dt>
                  <dd>{formatDateTime(message.createdAt)}</dd>
                </dl>
                <div className="case-actions">
                  <button type="button" className="button" disabled={!!busy} onClick={() => decide(report, "dismiss")}>
                    {hidden ? "Dismiss and show again" : "Dismiss reports"}
                  </button>
                  <button type="button" className="button button-danger" disabled={!!busy} onClick={() => decide(report, "remove")}>
                    Remove message
                  </button>
                  <button
                    type="button"
                    className="button button-danger"
                    disabled={!!busy}
                    onClick={() => decide(report, "remove-and-strike")}
                  >
                    Remove and add a strike
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <LoadMore hasMore={hasMore} loading={loading} onClick={loadMore} />
    </>
  );
}
