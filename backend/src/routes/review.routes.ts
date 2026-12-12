import { Router } from "express";
import { reviewController as controller } from "../controllers/review.controller.js";
import { requireAuth } from "../middleware/authenticate.js";
import { requireTrustedOrigin } from "../middleware/auth-origin.js";

const router = Router();
router.get("/game/:gameId/stats", controller.stats);
router.get("/game/:gameId", controller.list);
router.get("/mine/:gameId", requireAuth, controller.mine);
router.post("/", requireTrustedOrigin, requireAuth, controller.create);
router.patch("/:reviewId", requireTrustedOrigin, requireAuth, controller.update);
router.delete("/:reviewId", requireTrustedOrigin, requireAuth, controller.remove);

export default router;
