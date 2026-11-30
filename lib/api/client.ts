import { getApiBaseUrl } from "@/lib/env";
import type { ApiErrorResponse, ApiResponse } from "@/types/api";

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, message: string, code: string) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
  }
}

type RequestOptions = Omit<RequestInit, "body"> & {
  body?: unknown;
  /** Override default retry behaviour for transient 502/503/network failures. */
  retry?: number;
};

async function parseResponse<T>(response: Response): Promise<T> {
  const payload = (await response.json()) as ApiResponse<T> | ApiErrorResponse;

  if (!response.ok || !payload.success) {
    const errorPayload = payload as ApiErrorResponse;
    throw new ApiClientError(
      response.status,
      errorPayload.error?.message ?? "Request failed",
      errorPayload.error?.code ?? "REQUEST_FAILED",
    );
  }

  return payload.data;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function isRetryableStatus(status: number): boolean {
  return status === 502 || status === 503 || status === 504;
}

function isIdempotentMethod(method: string | undefined): boolean {
  const normalized = (method ?? "GET").toUpperCase();
  return normalized === "GET" || normalized === "HEAD" || normalized === "OPTIONS";
}

export async function apiClient<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, headers, retry, ...rest } = options;
  const method = (rest.method ?? (body !== undefined ? "POST" : "GET")).toUpperCase();
  // Retry GETs by default; allow callers to opt in for safe POSTs (e.g. login).
  const maxAttempts = Math.max(1, retry ?? (isIdempotentMethod(method) ? 3 : 1));
  const url = `${getApiBaseUrl()}${path.startsWith("/") ? path : `/${path}`}`;

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const response = await fetch(url, {
        credentials: "include",
        cache: "no-store",
        ...rest,
        method,
        headers: {
          Accept: "application/json",
          ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
          ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });

      if (isRetryableStatus(response.status) && attempt < maxAttempts) {
        await sleep(200 * attempt);
        continue;
      }

      return await parseResponse<T>(response);
    } catch (error) {
      lastError = error;
      const retryNetwork =
        !(error instanceof ApiClientError) &&
        attempt < maxAttempts &&
        (isIdempotentMethod(method) || (retry !== undefined && retry > 0));
      const retryBusy =
        error instanceof ApiClientError &&
        isRetryableStatus(error.status) &&
        attempt < maxAttempts &&
        (isIdempotentMethod(method) || (retry !== undefined && retry > 0));
      if (retryNetwork || retryBusy) {
        await sleep(200 * attempt);
        continue;
      }
      throw error;
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Request failed");
}

export async function apiUpload<T>(path: string, body: FormData): Promise<T> {
  const url = `${getApiBaseUrl()}${path.startsWith("/") ? path : `/${path}`}`;
  let lastError: unknown;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        method: "POST",
        credentials: "include",
        cache: "no-store",
        headers: { Accept: "application/json" },
        body,
      });
      if (isRetryableStatus(response.status) && attempt < 3) {
        await sleep(200 * attempt);
        continue;
      }
      return await parseResponse<T>(response);
    } catch (error) {
      lastError = error;
      if (
        attempt < 3 &&
        (!(error instanceof ApiClientError) || isRetryableStatus(error.status))
      ) {
        await sleep(200 * attempt);
        continue;
      }
      throw error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Upload failed");
}
