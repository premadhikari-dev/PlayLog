import type { Request, Response } from "express";
import { MIN_TASTE_GENRES, TASTE_GENRES } from "../config/tag-genres.config.js";
import { profiles } from "../services/profile.service.js";
import { toPublicUser } from "../types/auth.js";
import { sendSuccess } from "../utils/api-response.js";
import { AppError } from "../utils/app-error.js";
import { changePasswordSchema, updateProfileSchema } from "../validation/auth.schemas.js";
import { userParams } from "../validation/social.schemas.js";

function actor(req: Request) {
  if (!req.authUser) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required.");
  return req.authUser.id;
}

export const profile = {
  genreOptions(_req: Request, res: Response) {
    return sendSuccess(res, 200, { genres: TASTE_GENRES, minimum: MIN_TASTE_GENRES });
  },
  async update(req: Request, res: Response) {
    return sendSuccess(res, 200, { user: toPublicUser(await profiles.update(actor(req), updateProfileSchema.parse(req.body))) });
  },
  async changePassword(req: Request, res: Response) {
    return sendSuccess(res, 200, await profiles.changePassword(actor(req), changePasswordSchema.parse(req.body)));
  },
  async setAvatar(req: Request, res: Response) {
    return sendSuccess(res, 200, { user: toPublicUser(await profiles.setAvatar(actor(req), req.body)) });
  },
  async removeAvatar(req: Request, res: Response) {
    return sendSuccess(res, 200, { user: toPublicUser(await profiles.removeAvatar(actor(req))) });
  },
  async avatar(req: Request, res: Response) {
    const { bytes, type } = await profiles.avatar(userParams.parse(req.params).userId);
    // The frontend runs on another origin, and Helmet blocks cross-origin images by default.
    res.set({ "Content-Type": type, "Cross-Origin-Resource-Policy": "cross-origin", "Cache-Control": "public, max-age=86400" });
    return res.send(bytes);
  },
};
