"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Star } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { useAuth } from "@/hooks/useAuth";
import { reviewApi, ratingSteps, type Review, type ReviewSort } from "@/lib/reviews";
import { ApiError } from "@/lib/api";
import { ReviewForm } from "./ReviewForm";
import { ReviewResource } from "./ReviewResource";
import { ReviewActions } from "@/components/social/ReviewActions";
import { PlayerLink } from "@/components/social/Shared";
import "./reviews.css";

function ReviewCard({ review }: { review: Review }) {
  const { user } = useAuth();
  return <article className="community-review">
    <header><PlayerLink player={{ id: review.authorId, username: review.username }} />
      <span className="review-score"><Star size={15} aria-hidden /> {review.rating.toFixed(1)} / 5</span>
      <time dateTime={review.createdAt}>{new Date(review.createdAt).toLocaleDateString(undefined, { dateStyle: "medium" })}</time></header>
    {review.content && (review.containsSpoilers
      ? <details><summary>Spoiler · Show or hide review</summary><p>{review.content}</p></details>
      : <p>{review.content}</p>)}
    <ReviewActions key={user?.id ?? "guest"} viewer={user?.id} review={review} />
  </article>;
}

export function GameReviews({ game }: { game: number }) {
  const { user, isLoading, refreshUser } = useAuth();
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<ReviewSort>("newest");
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState("");
  const section = useRef<HTMLElement>(null);
  // This mounts after the game loads, when the browser has already given up on the #reviews link.
  useEffect(() => { if (location.hash === "#reviews") section.current?.scrollIntoView({ behavior: "instant" }); }, []);
  const stats = useCallback((signal: AbortSignal) => reviewApi.stats(game, signal), [game]);
  const list = useCallback((signal: AbortSignal) => reviewApi.list(game, page, sort, signal), [game, page, sort]);
  const mine = useCallback(async (signal: AbortSignal) => {
    try { return await reviewApi.mine(game, signal); }
    catch (error) {
      if (!signal.aborted && error instanceof ApiError && error.status === 401) await refreshUser();
      throw error;
    }
  }, [game, refreshUser]);
  function changed(message: string) {
    setPage(1);
    setRevision(n => n + 1);
    setNotice(message);
  }
  return <section ref={section} id="reviews" className="game-reviews" aria-labelledby="ratings-title">
    <h2 id="ratings-title">Ratings &amp; Reviews</h2>
    <div className="review-panels">
      <section className="review-panel">
        <h3>PlayLog community rating</h3>
        <ReviewResource key={revision} load={stats} label="Loading rating statistics">{data => <>
          <div className="community-average"><Star aria-hidden size={23} /> <strong>{data.averageRating?.toFixed(1) ?? "—"}</strong> / 5</div>
          <p>{data.totalRatings} {data.totalRatings === 1 ? "rating" : "ratings"} · {data.reviewCount} written {data.reviewCount === 1 ? "review" : "reviews"}</p>
          <ul className="rating-distribution" aria-label="Rating distribution">
            {[...ratingSteps].reverse().map(n => <li key={n}><span>{n.toFixed(1)}<span className="sr-only"> stars</span></span>
              <progress aria-label={n + " star ratings"} max={data.totalRatings || 1} value={data.distribution[n.toFixed(1)]} />
              <span>{data.distribution[n.toFixed(1)]}</span></li>)}
          </ul>
        </>}</ReviewResource>
      </section>
      <section className="review-panel">
        {isLoading ? <Spinner label="Checking your session" /> : user
          ? <ReviewResource key={user.id + ":" + revision} load={mine} label="Loading your review">{existing =>
            <ReviewForm game={game} existing={existing} changed={changed} />}</ReviewResource>
          : <><h3>Write a review</h3><p>Log in to rate this game or share your review.</p><Link className="button button-primary" href="/login">Log in to review</Link></>}
        <p role="status">{notice}</p>
      </section>
    </div>
    <div className="review-list-header"><h3>Community reviews</h3>
      <label>Sort reviews <select value={sort} onChange={e => { setSort(e.target.value as ReviewSort); setPage(1); }}>
        <option value="newest">Newest</option><option value="oldest">Oldest</option><option value="highest-rated">Highest rated</option>
      </select></label>
    </div>
    <ReviewResource key={[revision, page, sort].join(":")} load={list} label="Loading reviews">{data => <>
      {data.items.length ? data.items.map(review => <ReviewCard key={review.id} review={review} />)
        : <p>{page === 1 ? "No ratings or reviews yet." : "There are no reviews on this page."}</p>}
      {(page > 1 || data.pagination.totalPages > 1) && <nav aria-label="Review pages" className="review-buttons">
        <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
        <span>Page {page} of {Math.max(page, data.pagination.totalPages)}</span>
        <Button variant="secondary" disabled={page >= data.pagination.totalPages} onClick={() => setPage(page + 1)}>Next</Button>
      </nav>}
    </>}</ReviewResource>
  </section>;
}
