export type AuthenticatedUser = {
  id: string;
  username: string;
  email: string;
  bio: string | null;
  profileImage: string | null;
  createdAt: Date;
};

export type PublicUser = {
  id: string;
  /** `name` is the registration-facing alias for the existing `username` field. */
  name: string;
  username: string;
  email: string;
  bio: string | null;
  profileImage: string | null;
  createdAt: string;
};

export function toPublicUser(user: AuthenticatedUser): PublicUser {
  return {
    id: user.id,
    name: user.username,
    username: user.username,
    email: user.email,
    bio: user.bio,
    profileImage: user.profileImage,
    createdAt: user.createdAt.toISOString(),
  };
}
