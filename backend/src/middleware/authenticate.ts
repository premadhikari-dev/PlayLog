import type { RequestHandler } from "express";
import { findAuthenticatedUser, userIdFromToken } from "../services/auth.service.js";
import { AUTH_COOKIE_NAME, clearAuthCookie } from "../utils/auth-cookie.js";
import { AppError } from "../utils/app-error.js";

export const requireAuth: RequestHandler = async (req, res, next) => {
  const token: unknown = req.cookies?.[AUTH_COOKIE_NAME];
  if (typeof token !== "string" || token.length === 0) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication is required.");
  }

  let userId: string;
  try {
    userId = userIdFromToken(token);
  } catch {
    clearAuthCookie(res);
    throw new AppError(401, "UNAUTHENTICATED", "Authentication is required.");
  }

  const user = await findAuthenticatedUser(userId);
  if (!user) {
    clearAuthCookie(res);
    throw new AppError(401, "UNAUTHENTICATED", "Authentication is required.");
  }

  req.authUser = user;
  next();
};
