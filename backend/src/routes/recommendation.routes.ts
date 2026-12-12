import { Router } from "express";
import { recommendGames } from "../controllers/recommendation.controller.js";
import { requireAuth } from "../middleware/authenticate.js";

const recommendationRouter = Router();
recommendationRouter.get("/", requireAuth, recommendGames);

export default recommendationRouter;
