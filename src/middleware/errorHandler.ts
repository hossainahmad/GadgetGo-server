import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { ApiError } from "../utils/ApiError.js";
import { isProd } from "../config/env.js";

export function notFoundHandler(req: Request, res: Response) {
  res.status(404).json({
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
) {
  if (error instanceof ApiError) {
    return res.status(error.status).json({
      message: error.message,
      ...(error.details ? { details: error.details } : {}),
    });
  }

  if (error instanceof ZodError) {
    return res.status(400).json({
      message: "Validation failed",
      details: error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  const record = error as {
    name?: string;
    code?: number;
    message?: string;
    keyValue?: Record<string, unknown>;
  };

  if (record?.name === "CastError") {
    return res.status(400).json({ message: "Invalid identifier supplied" });
  }

  if (record?.code === 11000) {
    const field = Object.keys(record.keyValue ?? {})[0];
    return res.status(409).json({
      message: field ? `That ${field} is already in use` : "Duplicate record",
    });
  }

  console.error("[error]", error);

  res.status(500).json({
    message: "Something went wrong on our side",
    ...(isProd ? {} : { debug: record?.message }),
  });
}
