import type { Request, Response } from "express";
import { follows } from "../services/follow.service.js";
import { reviewLikes } from "../services/review-like.service.js";
import { comments } from "../services/comment.service.js";
import { getPlayerGames } from "../services/player-games.service.js";
import { getFeed, getPlayerReviews } from "../services/social-feed.service.js";
import { notifications } from "../services/notification.service.js";
import { sendSuccess } from "../utils/api-response.js";
import { AppError } from "../utils/app-error.js";
import { commentBody, commentParams, emptyBody, notificationParams, reviewParams, socialPageSchema, playerGamesSchema, userParams, userSearchSchema } from "../validation/social.schemas.js";

function actor(req: Request) {
  if (!req.authUser) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required.");
  return req.authUser.id;
}

export const social = {
  async searchUsers(req: Request, res: Response) {
    return sendSuccess(res, 200, await follows.search(userSearchSchema.parse(req.query)));
  },
  async topPlayers(_req: Request, res: Response) {
    return sendSuccess(res, 200, { items: await follows.top() });
  },
  async playerGames(req: Request, res: Response) {
    return sendSuccess(res, 200, await getPlayerGames(userParams.parse(req.params).userId, playerGamesSchema.parse(req.query)));
  },
  async playerReviews(req: Request, res: Response) {
    return sendSuccess(res, 200, await getPlayerReviews(userParams.parse(req.params).userId, socialPageSchema.parse(req.query)));
  },
  async profile(req: Request, res: Response) {
    return sendSuccess(res, 200, await follows.profile(userParams.parse(req.params).userId));
  },
  async unreadCount(req: Request, res: Response) {
    return sendSuccess(res, 200, await notifications.unreadCount(actor(req)));
  },
  async follow(req: Request, res: Response) {
    emptyBody.parse(req.body);
    return sendSuccess(res, 201, await follows.add(actor(req), userParams.parse(req.params).userId));
  },
  async unfollow(req: Request, res: Response) {
    emptyBody.parse(req.body);
    return sendSuccess(res, 200, await follows.remove(actor(req), userParams.parse(req.params).userId));
  },
  async followers(req: Request, res: Response) {
    return sendSuccess(res, 200, await follows.list(userParams.parse(req.params).userId, "followers", socialPageSchema.parse(req.query)));
  },
  async following(req: Request, res: Response) {
    return sendSuccess(res, 200, await follows.list(userParams.parse(req.params).userId, "following", socialPageSchema.parse(req.query)));
  },
  async counts(req: Request, res: Response) {
    return sendSuccess(res, 200, await follows.counts(userParams.parse(req.params).userId));
  },
  async followStatus(req: Request, res: Response) {
    return sendSuccess(res, 200, await follows.status(actor(req), userParams.parse(req.params).userId));
  },
  async like(req: Request, res: Response) {
    emptyBody.parse(req.body);
    return sendSuccess(res, 201, await reviewLikes.add(actor(req), reviewParams.parse(req.params).reviewId));
  },
  async unlike(req: Request, res: Response) {
    emptyBody.parse(req.body);
    return sendSuccess(res, 200, await reviewLikes.remove(actor(req), reviewParams.parse(req.params).reviewId));
  },
  async likeCount(req: Request, res: Response) {
    return sendSuccess(res, 200, await reviewLikes.count(reviewParams.parse(req.params).reviewId));
  },
  async likeStatus(req: Request, res: Response) {
    return sendSuccess(res, 200, await reviewLikes.status(actor(req), reviewParams.parse(req.params).reviewId));
  },
  async addComment(req: Request, res: Response) {
    const { content } = commentBody.parse(req.body);
    const comment = await comments.create(actor(req), reviewParams.parse(req.params).reviewId, content);
    return sendSuccess(res, 201, { comment });
  },
  async listComments(req: Request, res: Response) {
    return sendSuccess(res, 200, await comments.list(reviewParams.parse(req.params).reviewId, socialPageSchema.parse(req.query)));
  },
  async editComment(req: Request, res: Response) {
    const { content } = commentBody.parse(req.body);
    const comment = await comments.update(actor(req), commentParams.parse(req.params).commentId, content);
    return sendSuccess(res, 200, { comment });
  },
  async deleteComment(req: Request, res: Response) {
    emptyBody.parse(req.body);
    return sendSuccess(res, 200, await comments.remove(actor(req), commentParams.parse(req.params).commentId));
  },
  async feed(req: Request, res: Response) {
    return sendSuccess(res, 200, await getFeed(actor(req), socialPageSchema.parse(req.query)));
  },
  async listNotifications(req: Request, res: Response) {
    return sendSuccess(res, 200, await notifications.list(actor(req), socialPageSchema.parse(req.query)));
  },
  async readNotification(req: Request, res: Response) {
    emptyBody.parse(req.body);
    return sendSuccess(res, 200, await notifications.markRead(actor(req), notificationParams.parse(req.params).id));
  },
  async readAllNotifications(req: Request, res: Response) {
    emptyBody.parse(req.body);
    return sendSuccess(res, 200, await notifications.markAllRead(actor(req)));
  },
};
