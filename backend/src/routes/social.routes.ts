import { Router } from "express";
import { profile } from "../controllers/profile.controller.js";
import { social } from "../controllers/social.controller.js";
import { requireAuth } from "../middleware/authenticate.js";
import { requireTrustedOrigin } from "../middleware/auth-origin.js";

const router = Router();
const write = [requireTrustedOrigin, requireAuth];

router.get("/users", requireAuth, social.searchUsers);
router.get("/users/top", requireAuth, social.topPlayers);
router.get("/users/:userId", social.profile);
router.get("/users/:userId/avatar", profile.avatar);
router.get("/users/:userId/games", social.playerGames);
router.get("/users/:userId/reviews", social.playerReviews);
router.get("/notifications/unread-count", requireAuth, social.unreadCount);

router.post("/users/:userId/follow", write, social.follow);
router.delete("/users/:userId/follow", write, social.unfollow);
router.get("/users/:userId/followers", social.followers);
router.get("/users/:userId/following", social.following);
router.get("/users/:userId/follow-counts", social.counts);
router.get("/users/:userId/follow-status", requireAuth, social.followStatus);

router.post("/reviews/:reviewId/like", write, social.like);
router.delete("/reviews/:reviewId/like", write, social.unlike);
router.get("/reviews/:reviewId/likes", social.likeCount);
router.get("/reviews/:reviewId/like-status", requireAuth, social.likeStatus);
router.get("/reviews/:reviewId/comments", social.listComments);
router.post("/reviews/:reviewId/comments", write, social.addComment);
router.patch("/comments/:commentId", write, social.editComment);
router.delete("/comments/:commentId", write, social.deleteComment);

router.get("/feed", requireAuth, social.feed);
router.get("/notifications", requireAuth, social.listNotifications);
router.patch("/notifications/read-all", write, social.readAllNotifications);
router.patch("/notifications/:id/read", write, social.readNotification);

export default router;
