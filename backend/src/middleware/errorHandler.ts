import type { NextFunction, Request, Response } from "express";
import { log } from "../utils/logger.js";

/** body-parser passes http-errors with type entity.parse.failed */
function isMalformedJsonBody(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { status?: number; statusCode?: number; type?: string };
  const code = e.status ?? e.statusCode;
  if (code === 400 && e.type === "entity.parse.failed") return true;
  if (err instanceof SyntaxError) {
    const s = err as SyntaxError & { status?: number; body?: unknown };
    return s.status === 400 && "body" in s;
  }
  return false;
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (isMalformedJsonBody(err)) {
    log.warn("Invalid JSON body");
    res.status(400).json({ error: "Invalid JSON body" });
    return;
  }

  const message = err instanceof Error ? err.message : "Internal error";
  if (message === "Body must be a JSON object" || message.includes("required") || message.includes("must be")) {
    log.warn("Bad request", { message });
    res.status(400).json({ error: message });
    return;
  }
  log.error("Unhandled error", { message, err });
  res.status(500).json({ error: "Internal server error" });
}
