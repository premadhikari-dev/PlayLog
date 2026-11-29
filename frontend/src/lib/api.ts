export type ApiErrorDetail = {
  field: string;
  message: string;
};

type ErrorEnvelope = {
  success?: false;
  error?: {
    code?: string;
    message?: string;
    details?: ApiErrorDetail[];
  };
};

type SuccessEnvelope<T> = {
  success: true;
  data: T;
};

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
    public readonly details: ApiErrorDetail[] = [],
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const configuredApiUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
export const API_BASE_URL = (configuredApiUrl || "http://localhost:5000/api").replace(/\/+$/, "");

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`, {
      ...init,
      headers,
      credentials: "include",
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      "Could not reach the Playlog API. Check that the backend is running and try again.",
      0,
      "NETWORK_ERROR",
    );
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const envelope = payload as ErrorEnvelope | null;
    const apiError = envelope?.error;
    throw new ApiError(
      apiError?.message || "The request could not be completed. Please try again.",
      response.status,
      apiError?.code || "REQUEST_FAILED",
      Array.isArray(apiError?.details)
        ? apiError.details.filter(
            (detail): detail is ApiErrorDetail =>
              isRecord(detail) && typeof detail.field === "string" && typeof detail.message === "string",
          )
        : [],
    );
  }

  if (!isRecord(payload) || payload.success !== true || !("data" in payload)) {
    throw new ApiError("The API returned an unexpected response.", response.status, "INVALID_RESPONSE");
  }

  return (payload as SuccessEnvelope<T>).data;
}
