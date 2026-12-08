import { ApiError } from "./errors.js";

export function checkOrigin(req, res, next) {
  const { host, origin } = req.headers;
  const readOnly = ["GET", "HEAD", "OPTIONS"].includes(req.method);
  const frontend = URL.parse(process.env.FRONTEND_ORIGIN ?? "");
  const isFrontendOrigin =
    frontend?.protocol === "https:" && origin === frontend.origin;
  if (
    !readOnly &&
    origin &&
    !isFrontendOrigin &&
    origin !== `http://${host}` &&
    origin !== `https://${host}`
  ) {
    throw new ApiError(403, "Cross-origin requests are not allowed.");
  }
  next();
}

export function checkJsonType(req, res, next) {
  const hasBody =
    Number(req.headers["content-length"]) > 0 ||
    req.headers["transfer-encoding"];
  if (hasBody && !req.is("application/json")) {
    throw new ApiError(415, "Use application/json for request data.");
  }
  next();
}

export function checkJsonObject(req, res, next) {
  if (Array.isArray(req.body))
    throw new ApiError(400, "Invalid JSON request body.");
  req.body ??= {};
  next();
}

export function textField(value, label, maxLength) {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text || text.length > maxLength || text.includes("\u0000")) {
    throw new ApiError(400, `${label} must contain 1–${maxLength} characters.`);
  }
  return text;
}
