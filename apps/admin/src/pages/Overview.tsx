import type { AdminOverview } from "@chatflow/shared";

import { ListState, PageHeader } from "../components/ui";

/** The day's to-do list: queues first, then totals. */
export function Overview({ overview, error, onRetry }: { overview: AdminOverview | null; error: string | null; onRetry: () => void }) {
  if (!overview) {
    return (
      <>
        <PageHeader title="Overview" />
        <ListState loading={!error} error={error} empty emptyText="" onRetry={onRetry} />
      </>
    );
  }

  const todo = [
    {
      href: "#/reviews",
      count: overview.pendingReviews,
      text: overview.pendingReviews === 1 ? "blocked message is waiting for review" : "blocked messages are waiting for review",
    },
    {
      href: "#/reports",
      count: overview.openReports,
      text: overview.openReports === 1 ? "reported message needs a decision" : "reported messages need a decision",
    },
  ];
  const nothingToDo = todo.every((item) => item.count === 0);

  return (
    <>
      <PageHeader title="Overview" description={nothingToDo ? "Both queues are clear." : "Start with the queues."} />
      <ul className="todo">
        {todo.map((item) => (
          <li key={item.href} className={item.count > 0 ? "todo-open" : undefined}>
            <a href={item.href}>
              <strong>{item.count}</strong> {item.text}
            </a>
          </li>
        ))}
      </ul>
      <dl className="totals">
        <div>
          <dt>Members</dt>
          <dd>{overview.users}</dd>
        </div>
        <div>
          <dt>Muted or suspended</dt>
          <dd>{overview.restrictedUsers}</dd>
        </div>
        <div>
          <dt>Open rooms</dt>
          <dd>{overview.rooms}</dd>
        </div>
        <div>
          <dt>Live ads</dt>
          <dd>{overview.liveAds}</dd>
        </div>
      </dl>
    </>
  );
}
