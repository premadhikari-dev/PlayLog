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

export type RecommendationResponse = {
  items: Recommendation[];
  emptyReason: "INSUFFICIENT_HISTORY" | "NO_ELIGIBLE_MATCHES" | null;
  message: string | null;
};

export function getRecommendations(signal: AbortSignal) {
  return apiRequest<RecommendationResponse>("/recommendations", { signal });
}
