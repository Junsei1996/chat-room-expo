import { prisma } from "../prisma";

/**
 * Reporter weight: how much one member's report counts toward auto-hiding a message
 * (policy `hideAtReports`). Members whose reports moderators keep dismissing count for
 * less, so a few people can't hide messages they merely dislike. Their reports still
 * reach the admin queue either way.
 *
 * Only resolved reports count, and a member needs MIN_DISMISSED dismissals before their
 * weight drops at all, so one bad call doesn't penalize anyone.
 */
const MIN_DISMISSED = 3;
const MIN_DISMISSED_IGNORED = 5;

export type ReporterRecord = { dismissed: number; upheld: number };

export function reporterWeight({ dismissed, upheld }: ReporterRecord) {
  if (dismissed < MIN_DISMISSED || dismissed <= upheld) return 1;
  // Mostly dismissed (at least 5, and 3 or more for every upheld report): ignored for auto-hiding.
  if (dismissed >= MIN_DISMISSED_IGNORED && dismissed >= 3 * Math.max(upheld, 1)) return 0;
  return 0.5;
}

/** Dismissed and upheld report counts for each reporter. */
export async function reporterRecords(reporterIds: string[]) {
  const records = new Map<string, ReporterRecord>(reporterIds.map((id) => [id, { dismissed: 0, upheld: 0 }]));
  if (reporterIds.length === 0) return records;
  const rows = await prisma.flag.groupBy({
    by: ["reporterId", "status"],
    where: { reporterId: { in: reporterIds }, status: { in: ["DISMISSED", "UPHELD"] } },
    _count: { _all: true },
  });
  for (const row of rows) {
    const record = records.get(row.reporterId)!;
    if (row.status === "DISMISSED") record.dismissed = row._count._all;
    else record.upheld = row._count._all;
  }
  return records;
}

/** The weighted count of a message's open reports, compared against `hideAtReports`. */
export async function weightedOpenReports(messageId: string) {
  const flags = await prisma.flag.findMany({ where: { messageId, status: "OPEN" }, select: { reporterId: true } });
  const records = await reporterRecords(flags.map((flag) => flag.reporterId));
  return flags.reduce((sum, flag) => sum + reporterWeight(records.get(flag.reporterId)!), 0);
}
