import type { Prisma } from "@prisma/client";
import { prisma } from "../prisma";

/** Records an admin action in the audit log. */
export function logAdminAction(params: {
  adminId: string;
  action: string;
  targetType: "review" | "report" | "user" | "strike" | "room" | "ad" | "settings" | "device";
  targetId: string;
  details?: Prisma.InputJsonValue;
}) {
  return prisma.adminAction.create({ data: params });
}
