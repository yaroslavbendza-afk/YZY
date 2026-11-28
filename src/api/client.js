export const AUTH_EXPIRED_EVENT = "yzy:auth-expired";

export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function apiRequest(path, options = {}) {
  const {
    body,
    signal,
    method = "GET",
    suppressAuthEvent = false,
    contentType = "application/json",
  } = options;
  const settings = {
    method,
    signal,
    credentials: "same-origin",
    headers: { Accept: "application/json" },
  };

  if (body !== undefined) {
    settings.headers["Content-Type"] = contentType;
    settings.body =
      contentType === "application/json" ? JSON.stringify(body) : body;
  }

  let response;
  try {
    response = await fetch(`/api${path}`, settings);
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new ApiError("Cannot reach the server. Please try again.");
  }

  const text = response.status === 204 ? "" : await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new ApiError(
        "The server returned an invalid response.",
        response.status,
      );
    }
  }
  if (!response.ok) {
    if (response.status === 401 && !suppressAuthEvent) {
      window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
    }
    throw new ApiError(
      data?.message || "The request failed. Please try again.",
      response.status,
    );
  }
  return data;
}
