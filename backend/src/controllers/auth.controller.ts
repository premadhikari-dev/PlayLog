import type { Request, Response } from "express";
import { loginSchema, registerSchema } from "../validation/auth.schemas.js";
import { loginUser, registerUser } from "../services/auth.service.js";
import { clearAuthCookie, setAuthCookie } from "../utils/auth-cookie.js";
import { sendSuccess } from "../utils/api-response.js";
import { toPublicUser } from "../types/auth.js";
import { AppError } from "../utils/app-error.js";

export async function register(req: Request, res: Response) {
  const input = registerSchema.parse(req.body);
  const user = await registerUser(input);
  return sendSuccess(res, 201, { user: toPublicUser(user) });
}

export async function login(req: Request, res: Response) {
  const input = loginSchema.parse(req.body);
  const session = await loginUser(input);

  setAuthCookie(res, session.token);
  return sendSuccess(res, 200, { user: toPublicUser(session.user) });
}

export function logout(_req: Request, res: Response) {
  clearAuthCookie(res);
  return sendSuccess(res, 200, { message: "Logged out." });
}

export function me(req: Request, res: Response) {
  if (!req.authUser) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication is required.");
  }

  return sendSuccess(res, 200, { user: toPublicUser(req.authUser) });
}
