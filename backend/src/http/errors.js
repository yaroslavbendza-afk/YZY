export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function handleError(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error instanceof ApiError)
    return res.status(error.status).json({ message: error.message });
  if (error instanceof URIError)
    return res.status(400).json({ message: "Invalid request URL." });
  if (error.type === "entity.too.large")
    return res.status(413).json({ message: "Request body is too large." });
  if (error.status === 415)
    return res.status(415).json({ message: "Unsupported request encoding." });
  if (error.status === 400)
    return res.status(400).json({ message: "Invalid JSON request body." });

  console.error("YZY API request failed:", error.message);
  res
    .status(500)
    .json({ message: "The server could not complete this request." });
}
