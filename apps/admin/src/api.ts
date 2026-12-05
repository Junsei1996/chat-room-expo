import type { ApiError, AppMetadata } from "@chatflow/shared";

export const API_URL = (import.meta.env.VITE_API_URL as string | undefined) || "http://localhost:4000";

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

/** JSON fetch against the api. Phase 5 adds the admin token to every request. */
export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const error = body as Partial<ApiError> | null;
    throw new ApiRequestError(response.status, error?.code, error?.error ?? response.statusText);
  }
  return body as T;
}

export function getHealth() {
  return request<{ status: string }>("/health");
}

export function getMetadata() {
  return request<AppMetadata>("/api/meta");
}
