import { Router } from "express";
import rateLimit from "express-rate-limit";
import { createLibraryController } from "../controllers/library.controller.js";
import { requireAuth } from "../middleware/authenticate.js";
import { requireTrustedOrigin } from "../middleware/auth-origin.js";
import { sendFailure } from "../utils/api-response.js";

const libraryRouter = Router();
const controller = createLibraryController();

libraryRouter.use(rateLimit({
  windowMs: 60_000,
  limit: 120,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (_req, res) => sendFailure(res, 429, "RATE_LIMITED", "Too many library requests. Try again shortly."),
}));

// The same origin guard used by authentication protects cookie-authenticated writes from CSRF.
libraryRouter.use(requireTrustedOrigin);
libraryRouter.use(requireAuth);

libraryRouter.get("/", controller.getLibrary);
libraryRouter.get("/stats", controller.getStats);
libraryRouter.post("/", controller.addGame);
libraryRouter.patch("/:gameId", controller.updateGameStatus);
libraryRouter.delete("/:gameId", controller.removeGame);

export default libraryRouter;
