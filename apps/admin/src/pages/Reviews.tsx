import type { AdminReview } from "@chatflow/shared";
import { useState } from "react";

import { adminApi } from "../api";
import { Bubble, ListState, LoadMore, PageHeader, StatusBadge, useAction } from "../components/ui";
import { CATEGORY_LABELS, formatDateTime, timeAgo, usePaged } from "../lib";

const TABS: { status: AdminReview["status"]; label: string }[] = [
  { status: "PENDING", label: "Waiting" },
  { status: "APPROVED", label: "Restored" },
  { status: "REJECTED", label: "Kept blocked" },
];

/** Blocked messages whose senders asked for a second look. */
export function Reviews({ onChange }: { onChange: () => void }) {
  const [status, setStatus] = useState<AdminReview["status"]>("PENDING");
  const { items: data, error, loading, reload, hasMore, loadMore } = usePaged((cursor) => adminApi.reviews(status, cursor), [status]);
  const { busy, run } = useAction();
  const [notes, setNotes] = useState<Record<string, string>>({});

  const decide = (review: AdminReview, decision: "approve" | "reject") =>
    run(
      review.id + decision,
      () => adminApi.decideReview(review.id, decision, notes[review.id]),
      decision === "approve" ? "Message restored and strike removed" : "Block kept",
      () => {
        reload();
        onChange();
      },
    );

  return (
    <>
      <PageHeader
        title="Reviews"
        description="Members asked for these blocked messages to be checked. Restoring one shows it in the room again and removes its strike."
      />
      <div className="tabs" role="tablist">
        {TABS.map((tab) => (
          <button
            key={tab.status}
            type="button"
            role="tab"
            aria-selected={status === tab.status}
            className="tab"
            onClick={() => setStatus(tab.status)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <ListState
        loading={loading}
        error={error}
        empty={!data.length}
        emptyText={status === "PENDING" ? "No reviews waiting. New requests appear here." : "Nothing here yet."}
        onRetry={reload}
      />

      <ol className="cases">
        {data.map((review) => (
          <li key={review.id} className="case">
            <Bubble
              sender={review.user.name}
              content={review.message.content}
              imageUrl={review.message.imageUrl}
              blocked
            />
            <div className="case-body">
              <p className="case-title">
                Blocked for <strong>{CATEGORY_LABELS[review.message.category]}</strong>
              </p>
              {review.message.reason ? <p className="muted">Why it was blocked: {review.message.reason}</p> : null}
              <dl className="facts">
                <dt>Sender</dt>
                <dd>
                  {review.user.name} <span className="muted">{review.user.email}</span> <StatusBadge status={review.user.status} />
                </dd>
                <dt>Active strikes</dt>
                <dd>{review.user.activeStrikes}</dd>
                <dt>Room</dt>
                <dd>{review.message.room.name}</dd>
                <dt>Asked</dt>
                <dd title={formatDateTime(review.createdAt)}>{timeAgo(review.createdAt)}</dd>
              </dl>
              {review.status === "PENDING" ? (
                <>
                  <label className="note">
                    Note for the record (optional)
                    <input
                      value={notes[review.id] ?? ""}
                      onChange={(e) => setNotes({ ...notes, [review.id]: e.target.value })}
                      maxLength={500}
                    />
                  </label>
                  <div className="case-actions">
                    <button
                      type="button"
                      className="button button-primary"
                      disabled={!!busy}
                      onClick={() => decide(review, "approve")}
                    >
                      Restore message
                    </button>
                    <button type="button" className="button" disabled={!!busy} onClick={() => decide(review, "reject")}>
                      Keep blocked
                    </button>
                  </div>
                </>
              ) : (
                <p className="muted">
                  {review.status === "APPROVED" ? "Restored" : "Kept blocked"} {formatDateTime(review.resolvedAt)}
                  {review.adminNote ? `: ${review.adminNote}` : ""}
                </p>
              )}
            </div>
          </li>
        ))}
      </ol>
      <LoadMore hasMore={hasMore} loading={loading} onClick={loadMore} />
    </>
  );
}
