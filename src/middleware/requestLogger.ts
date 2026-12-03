import { randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";

/**
 * Attaches a request id (honouring an upstream proxy's header) and logs one
 * line per completed response. Mount this first so 404s and auth failures are
 * logged too.
 */
export function requestLogger(req: Request, res: Response, next: NextFunction) {
  const incoming = req.header("x-request-id");
  const requestId =
    incoming && incoming.length > 0 && incoming.length <= 100
      ? incoming
      : randomUUID();

  res.setHeader("X-Request-Id", requestId);

  const startedAt = process.hrtime.bigint();

  res.on("finish", () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    console.log(
      `[http] ${req.method} ${req.originalUrl} ${res.statusCode} ${durationMs.toFixed(1)}ms ${requestId}`,
    );
  });

  next();
}
