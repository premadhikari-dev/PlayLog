"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Compass, RefreshCw } from "lucide-react";
import { GameCard, GameGrid } from "@/components/games/GameCard";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/hooks/useAuth";
import { ApiError } from "@/lib/api";
import { getRecommendations, type RecommendationResponse } from "@/lib/recommendations";

type Result = { data: RecommendationResponse } | { error: string };

function RecommendationResults() {
  const { refreshUser } = useAuth();
  const [result, setResult] = useState<Result | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const request = new AbortController();

    void getRecommendations(request.signal)
      .then(data => {
        if (!request.signal.aborted) setResult({ data });
      })
      .catch((error: unknown) => {
        if (request.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) void refreshUser();
        setResult({ error: error instanceof ApiError ? error.message : "Please try again." });
      });

    return () => request.abort();
  }, [attempt, refreshUser]);

  if (!result) {
    return <div role="status" aria-label="Loading recommendations"><GameGrid games={[]} loading skeletonCount={6} /></div>;
  }

  if ("error" in result) {
    return (
      <div className="catalogue-state catalogue-error-state" role="alert">
        <span className="catalogue-state-icon"><RefreshCw size={22} aria-hidden="true" /></span>
        <h2>Couldn’t load recommendations</h2>
        <p>{result.error}</p>
        <Button variant="secondary" onClick={() => {
          setResult(null);
          setAttempt(value => value + 1);
        }}>Try again</Button>
      </div>
    );
  }

  const { items, emptyReason, message } = result.data;
  if (items.length === 0) {
    const needsHistory = emptyReason === "INSUFFICIENT_HISTORY";
    return (
      <div className="catalogue-state">
        <span className="catalogue-state-icon"><Compass size={22} aria-hidden="true" /></span>
        <h2>{needsHistory ? "Build your gaming history" : "No new genre matches yet"}</h2>
        <p>{message ?? "There are no recommendations to show right now."}</p>
        {needsHistory && <p>Add games to your library and mark what you’re playing or have played, or rate games from their detail pages.</p>}
        <Link href="/games" className="button button-primary">Browse games</Link>
      </div>
    );
  }

  return (
    <div className="game-grid">
      {items.map(item => {
        const matchId = `genre-match-${item.gameId}`;
        return (
          <GameCard
            key={item.gameId}
            game={{
              id: item.gameId,
              name: item.title,
              released: item.releaseDate,
              background_image: item.coverImage,
              genres: item.genres,
            }}
            genreLimit={item.genres.length}
            describedBy={matchId}
          >
            <div className="recommendation-match" id={matchId}>
              <strong>{Math.round(item.similarity * 100)}% genre similarity</strong>
              <p>{item.explanation}</p>
            </div>
          </GameCard>
        );
      })}
    </div>
  );
}

export function Recommendations() {
  const { user } = useAuth();
  return (
    <section className="container catalogue-page" aria-labelledby="recommendations-title">
      <header className="catalogue-page-heading">
        <h1 id="recommendations-title">Recommendations</h1>
        <p>Find games that share genres with the games you play and rate.</p>
      </header>
      {user && <RecommendationResults key={user.id} />}
    </section>
  );
}
