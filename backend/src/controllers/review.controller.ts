import type { Request, Response } from "express";
import { sendSuccess } from "../utils/api-response.js";
import { reviews } from "../services/review.service.js";
import { createReviewSchema, editReviewSchema, gameParams, reviewParams, reviewQuerySchema } from "../validation/review.schemas.js";

export const reviewController = {
  async create(req: Request, res: Response) {
    const review = await reviews.create(req.authUser!.id, createReviewSchema.parse(req.body));
    return sendSuccess(res, 201, { review });
  },
  async list(req: Request, res: Response) {
    const { gameId } = gameParams.parse(req.params);
    return sendSuccess(res, 200, await reviews.list(gameId, reviewQuerySchema.parse(req.query)));
  },
  async stats(req: Request, res: Response) {
    const { gameId } = gameParams.parse(req.params);
    return sendSuccess(res, 200, { stats: await reviews.stats(gameId) });
  },
  async mine(req: Request, res: Response) {
    const { gameId } = gameParams.parse(req.params);
    return sendSuccess(res, 200, { review: await reviews.mine(req.authUser!.id, gameId) });
  },
  async update(req: Request, res: Response) {
    const { reviewId } = reviewParams.parse(req.params);
    const review = await reviews.update(req.authUser!.id, reviewId, editReviewSchema.parse(req.body));
    return sendSuccess(res, 200, { review });
  },
  async remove(req: Request, res: Response) {
    const { reviewId } = reviewParams.parse(req.params);
    return sendSuccess(res, 200, await reviews.remove(req.authUser!.id, reviewId));
  },
};
