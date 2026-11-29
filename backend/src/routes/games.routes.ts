import { Router } from "express";
import rateLimit from "express-rate-limit";
import { createGamesController, type GamesControllerService } from "../controllers/games.controller.js";
import { sendFailure } from "../utils/api-response.js";

export function createGamesRouter(service?: GamesControllerService) {
  const gamesRouter = Router();
  const controller = createGamesController(service);

  // Catalogue requests consume the upstream RAWG quota, so bound bursts per client IP.
  gamesRouter.use(rateLimit({
    windowMs: 60_000,
    limit: 60,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, res) => sendFailure(res, 429, "RATE_LIMITED", "Too many catalogue requests. Try again shortly."),
  }));

  gamesRouter.get("/games/search", controller.searchGames);
  gamesRouter.get("/games", controller.getGames);
  gamesRouter.get("/games/:id", controller.getGame);
  gamesRouter.get("/genres", controller.getGenres);

  return gamesRouter;
}

const gamesRouter = createGamesRouter();

export default gamesRouter;
