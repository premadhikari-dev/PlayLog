import { apiRequest } from "@/lib/api";

export type Recommendation = {
  gameId: number;
  title: string;
  coverImage: string | null;
  releaseDate: string | null;
  genres: { id: string; name: string }[];
  similarity: number;
  sharedGenres: string[];
  explanation: string;
};

export type FollowingRecommendation = Omit<Recommendation, "similarity" | "sharedGenres"> & {
  kind: "FAMILIAR" | "NEW";
  score: number;
};

export type RecommendationResponse<T = Recommendation> = {
  items: T[];
  emptyReason: "INSUFFICIENT_HISTORY" | "NO_ELIGIBLE_MATCHES" | "NO_FOLLOWING" | null;
  message: string | null;
};

export function getRecommendations(signal: AbortSignal) {
  return apiRequest<RecommendationResponse>("/recommendations", { signal });
}

export function getFollowingRecommendations(signal: AbortSignal) {
  return apiRequest<RecommendationResponse<FollowingRecommendation>>("/recommendations/following", { signal });
}
