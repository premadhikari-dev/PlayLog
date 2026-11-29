import "dotenv/config";
import { z } from "zod";

const environmentSchema = z.object({
  DATABASE_URL: z.string().url(),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  JWT_SECRET: z.string().min(32),
  FRONTEND_URL: z
    .string()
    .url()
    .transform((value) => new URL(value).origin)
    .default("http://localhost:3000"),
  AUTH_COOKIE_SAME_SITE: z.enum(["lax", "strict", "none"]).default("lax"),
  RAWG_API_KEY: z.string().optional(),
}).refine(
  (values) => values.AUTH_COOKIE_SAME_SITE !== "none" || values.NODE_ENV === "production",
  {
    path: ["AUTH_COOKIE_SAME_SITE"],
    message: "SameSite=None requires NODE_ENV=production so the cookie can use Secure.",
  },
);

export const env = environmentSchema.parse(process.env);
