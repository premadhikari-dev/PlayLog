import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
import { AppError } from "../utils/app-error.js";
import { sendFailure } from "../utils/api-response.js";

export const notFoundHandler: RequestHandler = (req, res) =>
  sendFailure(res, 404, "NOT_FOUND", `No route matches ${req.method} ${req.path}.`);

export const errorHandler: ErrorRequestHandler = (error: unknown, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  if (error instanceof AppError) {
    return sendFailure(res, error.statusCode, error.code, error.message);
  }

  if (error instanceof ZodError) {
    return sendFailure(res, 400, "VALIDATION_ERROR", "Request validation failed.",
      error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message })),
    );
  }

  if (typeof error === "object" && error !== null && "status" in error) {
    const status = error.status;
    if (typeof status === "number" && status >= 400 && status < 500) {
      return sendFailure(res, status, "INVALID_REQUEST", "The request could not be processed.");
    }
  }

  // Keep diagnostics out of the response and avoid logging request bodies or credentials.
  console.error("Unhandled API error", error instanceof Error ? error.name : "UnknownError");
  return sendFailure(res, 500, "INTERNAL_ERROR", "An unexpected error occurred.");
};
