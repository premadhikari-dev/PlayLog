import rateLimit from "express-rate-limit";
import { sendFailure } from "../utils/api-response.js";

function createAuthRateLimit(windowMs: number, limit: number, identifier: string) {
  return rateLimit({
    windowMs,
    limit,
    identifier,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, res) =>
      sendFailure(res, 429, "AUTH_RATE_LIMITED", "Too many authentication attempts. Please try again later."),
  });
}

export const registrationRateLimit = createAuthRateLimit(60 * 60 * 1000, 5, "registration");
export const loginRateLimit = createAuthRateLimit(15 * 60 * 1000, 10, "login");
export const passwordRateLimit = createAuthRateLimit(15 * 60 * 1000, 10, "password");
