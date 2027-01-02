import type { Request, Response } from "express";
import { getFollowingRecommendations } from "../services/following-recommendation.service.js";
import { getRecommendations } from "../services/recommendation.service.js";
import { AppError } from "../utils/app-error.js";
import { sendSuccess } from "../utils/api-response.js";
import { recommendationQuerySchema } from "../validation/recommendation.schemas.js";

export async function recommendFromFollowing(req: Request, res: Response) {
  if (!req.authUser) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required.");
  const { limit } = recommendationQuerySchema.parse(req.query);
  return sendSuccess(res, 200, await getFollowingRecommendations(req.authUser.id, limit));
}

export async function recommendGames(req: Request, res: Response) {
  if (!req.authUser) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required.");
  const { limit } = recommendationQuerySchema.parse(req.query);
  return sendSuccess(res, 200, await getRecommendations(req.authUser.id, limit));
}
