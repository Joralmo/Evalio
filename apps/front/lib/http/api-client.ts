import { publicEnv } from "@/lib/env";

export class ApiClientError extends Error {
  readonly status: number;
  readonly payload: unknown;

  constructor(message: string, status: number, payload: unknown) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.payload = payload;
  }
}

interface ApiClientOptions extends Omit<RequestInit, "body"> {
  body?: BodyInit | null;
  token?: string;
}

export async function apiClient<T>(
  path: string,
  options: ApiClientOptions = {},
): Promise<T> {
  const headers = new Headers(options.headers);

  if (options.token) {
    headers.set("Authorization", `Bearer ${options.token}`);
  }

  const response = await fetch(buildApiUrl(path), {
    ...options,
    headers,
    cache: options.cache ?? "no-store",
  });

  const payload = await parseResponsePayload(response);

  if (!response.ok) {
    throw new ApiClientError(
      resolveErrorMessage(payload, response.status),
      response.status,
      payload,
    );
  }

  return payload as T;
}

function buildApiUrl(path: string): string {
  if (/^https?:\/\//.test(path)) {
    return path;
  }

  const normalizedPath = path.startsWith("/") ? path.slice(1) : path;
  return `${publicEnv.apiUrl}/${normalizedPath}`;
}

async function parseResponsePayload(response: Response): Promise<unknown> {
  const contentType = response.headers.get("content-type") ?? "";

  if (contentType.includes("application/json")) {
    return response.json();
  }

  const text = await response.text();
  return text.length > 0 ? text : null;
}

function resolveErrorMessage(payload: unknown, status: number): string {
  if (
    payload &&
    typeof payload === "object" &&
    "message" in payload &&
    typeof payload.message === "string"
  ) {
    return payload.message;
  }

  if (status === 401 || status === 403) {
    return "Tu sesión venció. Entra de nuevo para continuar.";
  }

  return "No fue posible completar la solicitud.";
}
