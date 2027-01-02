import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { prisma } from "../db/prisma.js";
import type { AuthenticatedUser } from "../types/auth.js";
import type { LoginInput, RegisterInput } from "../validation/auth.schemas.js";
import { AUTH_TOKEN_TTL_SECONDS } from "../utils/auth-cookie.js";
import { AppError } from "../utils/app-error.js";
import { tasteGenreIds } from "./taste.service.js";

export const BCRYPT_ROUNDS = 12;
const JWT_ISSUER = "playlog-api";
const JWT_AUDIENCE = "playlog-web";

export const safeUserSelect = {
  id: true,
  username: true,
  email: true,
  bio: true,
  profileImage: true,
  createdAt: true,
} as const;

// Compare unknown emails against a real bcrypt hash too, reducing timing differences.
const dummyPasswordHash = bcrypt.hash("playlog-invalid-login-dummy-password", BCRYPT_ROUNDS);

export function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

export async function registerUser(input: RegisterInput): Promise<AuthenticatedUser> {
  const [existingEmail, existingUsername] = await Promise.all([
    prisma.user.findFirst({
      where: { email: { equals: input.email, mode: "insensitive" } },
      select: { id: true },
    }),
    prisma.user.findFirst({
      where: { username: { equals: input.name, mode: "insensitive" } },
      select: { id: true },
    }),
  ]);

  if (existingEmail) {
    throw new AppError(409, "EMAIL_ALREADY_REGISTERED", "An account with this email already exists.");
  }
  if (existingUsername) {
    throw new AppError(409, "NAME_ALREADY_IN_USE", "This name is already in use.");
  }

  const genreIds = await tasteGenreIds(input.genres);
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);

  try {
    return await prisma.user.create({
      data: {
        // The existing schema has `username`, not `name` or `role`; registration always creates a user account.
        username: input.name,
        email: input.email,
        passwordHash,
        genres: { create: genreIds.map((genreId) => ({ genreId })) },
      },
      select: safeUserSelect,
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AppError(409, "ACCOUNT_ALREADY_EXISTS", "An account with this email or name already exists.");
    }
    throw error;
  }
}

export async function loginUser(input: LoginInput): Promise<{ user: AuthenticatedUser; token: string }> {
  const user = await prisma.user.findFirst({
    where: { email: { equals: input.email, mode: "insensitive" } },
    select: { ...safeUserSelect, passwordHash: true },
  });

  const hashToCompare = user?.passwordHash ?? (await dummyPasswordHash);
  const passwordMatches = await bcrypt.compare(input.password, hashToCompare);

  if (!user || !passwordMatches) {
    throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
  }

  const { passwordHash: _passwordHash, ...safeUser } = user;
  const token = jwt.sign({}, env.JWT_SECRET, {
    subject: user.id,
    algorithm: "HS256",
    expiresIn: AUTH_TOKEN_TTL_SECONDS,
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });

  return { user: safeUser, token };
}

export function userIdFromToken(token: string): string {
  const payload = jwt.verify(token, env.JWT_SECRET, {
    algorithms: ["HS256"],
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });

  if (typeof payload === "string" || typeof payload.sub !== "string") {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication is required.");
  }

  return payload.sub;
}

export function findAuthenticatedUser(userId: string): Promise<AuthenticatedUser | null> {
  return prisma.user.findUnique({
    where: { id: userId },
    select: safeUserSelect,
  });
}
