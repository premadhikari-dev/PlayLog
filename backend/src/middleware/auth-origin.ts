import type { RequestHandler } from "express";
import { env } from "../config/env.js";
import { AppError } from "../utils/app-error.js";

/** Browsers send Origin for cross-origin POSTs; reject an unexpected origin even if CORS hides the response. */
export const requireTrustedOrigin: RequestHandler = (req, _res, next) => {
  const origin = req.get("origin");
  if (origin && origin !== env.FRONTEND_URL) {
    throw new AppError(403, "ORIGIN_NOT_ALLOWED", "This request origin is not allowed.");
  }
  next();
};
