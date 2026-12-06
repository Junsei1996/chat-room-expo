import type {
  AdInput,
  AdminAd,
  AdminAuditEntry,
  AdminOverview,
  AdminReport,
  AdminReview,
  AdminRoom,
  AdminUser,
  AdminUserDetail,
  ApiError,
  Page,
  AppSettings,
  ReportDecision,
  RoomUpdateInput,
  StatusChangeInput,
  TwoFactorEnabled,
  TwoFactorSetup,
  TwoFactorStatus,
  TwoFactorVerified,
  User,
} from "@chatflow/shared";

export const API_URL = (import.meta.env.VITE_API_URL as string | undefined) || "http://localhost:4000";

const SESSION_KEY = "chatflow_admin_session";

export type Session = { token: string; user: User };

/** The admin session lives in sessionStorage, so closing the browser signs out. */
export function loadSession(): Session | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

export function saveSession(session: Session | null) {
  if (session) sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  else sessionStorage.removeItem(SESSION_KEY);
}

/** A failed request, carrying the api's error code when it sent one. */
export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiError["code"] | undefined,
    message: string,
  ) {
    super(message);
  }
}

/** Called when the session stops working (expired, demoted, suspended). Set by App. */
let onSessionEnded: (() => void) | null = null;
export function setSessionEndedHandler(handler: (() => void) | null) {
  onSessionEnded = handler;
}

const SESSION_ENDING = new Set(["AUTH_REQUIRED", "INVALID_TOKEN", "ACCOUNT_NOT_FOUND", "ACCOUNT_SUSPENDED", "ACCOUNT_BANNED", "FORBIDDEN", "TWO_FACTOR_REQUIRED"]);

/**
 * `token` overrides the saved session: sign-in uses it for the two-factor step, before a
 * session exists (and a failure then doesn't end any session).
 */
async function request<T>(path: string, init?: RequestInit, token?: string): Promise<T> {
  const session = token ? null : loadSession();
  const bearer = token ?? session?.token;
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      ...init?.headers,
    },
  });
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const error = body as Partial<ApiError> | null;
    if (session && error?.code && SESSION_ENDING.has(error.code)) onSessionEnded?.();
    throw new ApiRequestError(response.status, error?.code, error?.error ?? response.statusText);
  }
  return body as T;
}

const cursorParam = (cursor?: string | null) => (cursor ? `&cursor=${encodeURIComponent(cursor)}` : "");

const post = <T = void>(path: string, body?: unknown, token?: string) =>
  request<T>(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) }, token);

export const adminApi = {
  login: (email: string, password: string) => post<{ token: string; user: User }>("/api/auth/login", { email, password }),

  // Two-factor sign-in, with the password-only token from login (see pages/Login.tsx).
  twoFactorStatus: (token: string) => request<TwoFactorStatus>("/api/admin/2fa", undefined, token),
  startTwoFactorSetup: (token: string) => post<TwoFactorSetup>("/api/admin/2fa/setup", undefined, token),
  enableTwoFactor: (token: string, code: string) => post<TwoFactorEnabled>("/api/admin/2fa/enable", { code }, token),
  verifyTwoFactor: (token: string, input: { code: string } | { recoveryCode: string }) =>
    post<TwoFactorVerified>("/api/admin/2fa/verify", input, token),

  overview: () => request<AdminOverview>("/api/admin/overview"),

  reviews: (status: AdminReview["status"], cursor?: string | null) =>
    request<Page<AdminReview>>(`/api/admin/reviews?status=${status}${cursorParam(cursor)}`),
  decideReview: (id: string, decision: "approve" | "reject", note?: string) =>
    post(`/api/admin/reviews/${id}/${decision}`, { note }),

  reports: (cursor?: string | null) => request<Page<AdminReport>>(`/api/admin/reports?${cursorParam(cursor)}`),
  decideReport: (messageId: string, decision: ReportDecision) => post(`/api/admin/reports/${messageId}`, { decision }),

  users: (search: string, status: string, cursor?: string | null) =>
    request<Page<AdminUser>>(`/api/admin/users?search=${encodeURIComponent(search)}&status=${status}${cursorParam(cursor)}`),
  user: (id: string) => request<AdminUserDetail>(`/api/admin/users/${id}`),
  setUserStatus: (id: string, input: StatusChangeInput) => post(`/api/admin/users/${id}/status`, input),
  revokeStrike: (id: string) => post(`/api/admin/strikes/${id}/revoke`),
  setDeviceBanned: (id: string, banned: boolean, reason?: string) =>
    post(`/api/admin/devices/${id}/${banned ? "ban" : "unban"}`, banned ? { reason } : undefined),

  rooms: (search: string, state: string, cursor?: string | null) =>
    request<Page<AdminRoom>>(`/api/admin/rooms?search=${encodeURIComponent(search)}&state=${state}${cursorParam(cursor)}`),
  updateRoom: (id: string, input: RoomUpdateInput) =>
    request<void>(`/api/admin/rooms/${id}`, { method: "PATCH", body: JSON.stringify(input) }),
  setRoomClosed: (id: string, closed: boolean) => post(`/api/admin/rooms/${id}/${closed ? "close" : "reopen"}`),

  ads: () => request<AdminAd[]>("/api/admin/ads"),
  createAd: (input: AdInput) => post<AdminAd>("/api/admin/ads", input),
  updateAd: (id: string, input: Partial<AdInput>) =>
    request<void>(`/api/admin/ads/${id}`, { method: "PATCH", body: JSON.stringify(input) }),

  settings: () => request<AppSettings>("/api/admin/settings"),
  saveSettings: (settings: AppSettings) =>
    request<AppSettings>("/api/admin/settings", { method: "PUT", body: JSON.stringify(settings) }),

  audit: (cursor?: string | null) => request<Page<AdminAuditEntry>>(`/api/admin/audit?${cursorParam(cursor)}`),
};
