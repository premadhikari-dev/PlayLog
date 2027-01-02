import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env.js";
import authRouter from "./routes/auth.routes.js";
import gamesRouter from "./routes/games.routes.js";
import libraryRouter from "./routes/library.routes.js";
import reviewRouter from "./routes/review.routes.js";
import profileRouter from "./routes/profile.routes.js";
import recommendationRouter from "./routes/recommendation.routes.js";
import socialRouter from "./routes/social.routes.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";

const app = express();

app.disable("x-powered-by");
app.use(helmet());
app.use(cors({ origin: env.FRONTEND_URL, credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

app.use("/api/auth", authRouter);
app.use("/api/library", libraryRouter);
app.use("/api/reviews", reviewRouter);
app.use("/api/recommendations", recommendationRouter);
app.use("/api/profile", profileRouter);
app.use("/api", socialRouter);
app.use("/api", gamesRouter);
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
