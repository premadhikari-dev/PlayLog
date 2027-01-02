import express, { Router } from "express";
import { profile } from "../controllers/profile.controller.js";
import { requireTrustedOrigin } from "../middleware/auth-origin.js";
import { passwordRateLimit } from "../middleware/auth-rate-limits.js";
import { requireAuth } from "../middleware/authenticate.js";

const router = Router();

router.get("/genre-options", profile.genreOptions);
router.patch("/", requireTrustedOrigin, requireAuth, profile.update);
router.post("/password", requireTrustedOrigin, requireAuth, passwordRateLimit, profile.changePassword);
router.put("/avatar", requireTrustedOrigin, requireAuth, express.raw({ type: ["image/jpeg", "image/png"], limit: "512kb" }), profile.setAvatar);
router.delete("/avatar", requireTrustedOrigin, requireAuth, profile.removeAvatar);

export default router;
