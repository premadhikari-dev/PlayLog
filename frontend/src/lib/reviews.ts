import { apiRequest, ApiError } from "@/lib/api";

export type ReviewInput = { rating: number; content: string; containsSpoilers: boolean };
export type Review = ReviewInput & {
  authorId: string; likeCount: number; commentCount: number;
  id: string; gameId: number; username: string; createdAt: string; updatedAt: string;
};
export type ReviewSort = "newest" | "oldest" | "highest-rated";
export type ReviewPage = {
  items: Review[];
  pagination: { page: number; pageSize: number; totalItems: number; totalPages: number };
};
export type RatingStats = {
  averageRating: number | null; totalRatings: number; reviewCount: number; distribution: Record<string, number>;
};

export const ratingSteps = Array.from({ length: 10 }, (_, index) => (index + 1) / 2);

export function reviewError(error: unknown) {
  if (error instanceof ApiError && error.details.length)
    return error.details.map(detail => [detail.field, detail.message].filter(Boolean).join(": ")).join(" ");
  return error instanceof Error ? error.message : "The request failed. Please try again.";
}

export const reviewApi = {
  list(game: number, page: number, sort: ReviewSort, signal: AbortSignal) {
    return apiRequest<ReviewPage>(`/reviews/game/${game}?page=${page}&pageSize=5&sortBy=${sort}`, { signal });
  },
  async stats(game: number, signal: AbortSignal) {
    return (await apiRequest<{ stats: RatingStats }>(`/reviews/game/${game}/stats`, { signal })).stats;
  },
  async mine(game: number, signal: AbortSignal) {
    return (await apiRequest<{ review: Review | null }>(`/reviews/mine/${game}`, { signal })).review;
  },
  save(gameId: number, reviewId: string | undefined, input: ReviewInput) {
    return apiRequest<{ review: Review }>(reviewId ? `/reviews/${reviewId}` : "/reviews", {
      method: reviewId ? "PATCH" : "POST",
      body: JSON.stringify(reviewId ? input : { gameId, ...input }),
    });
  },
  remove(id: string) {
    return apiRequest<{ removed: true }>(`/reviews/${id}`, { method: "DELETE" });
  },
};
