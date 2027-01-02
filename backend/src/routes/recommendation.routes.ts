import { Router } from "express";
import { recommendFromFollowing, recommendGames } from "../controllers/recommendation.controller.js";
import { requireAuth } from "../middleware/authenticate.js";

const recommendationRouter = Router();
recommendationRouter.get("/", requireAuth, recommendGames);
recommendationRouter.get("/following", requireAuth, recommendFromFollowing);

export default recommendationRouter;
