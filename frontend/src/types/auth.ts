export type UserProfile = {
  id: string;
  name: string;
  username: string;
  email: string;
  bio: string | null;
  profileImage: string | null;
  createdAt: string;
};

export type AuthPayload = {
  user: UserProfile;
};
