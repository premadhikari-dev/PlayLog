import { Router } from "express";
import { login, logout, me, register } from "../controllers/auth.controller.js";
import { requireAuth } from "../middleware/authenticate.js";
import { requireTrustedOrigin } from "../middleware/auth-origin.js";
import { loginRateLimit, registrationRateLimit } from "../middleware/auth-rate-limits.js";

const authRouter = Router();

// Apply to every auth endpoint, including read-only /me requests, so a sibling or
// unexpected origin cannot use the browser's ambient cookie as an auth oracle.
authRouter.use(requireTrustedOrigin);

authRouter.post("/register", registrationRateLimit, register);
authRouter.post("/login", loginRateLimit, login);
authRouter.post("/logout", logout);
authRouter.get("/me", requireAuth, me);

export default authRouter;
