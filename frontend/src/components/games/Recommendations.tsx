"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { Compass, RefreshCw } from "lucide-react";
import { GameCard, GameGrid } from "@/components/games/GameCard";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/hooks/useAuth";
import { ApiError } from "@/lib/api";
import {
  getFollowingRecommendations, getRecommendations, type Recommendation, type RecommendationResponse,
} from "@/lib/recommendations";

type Card = Omit<Recommendation, "similarity" | "sharedGenres">;

function RecommendationResults<T extends Card>({ load, children }: {
  load: (signal: AbortSignal) => Promise<RecommendationResponse<T>>; children: (items: T[]) => ReactNode;
}) {
  const { refreshUser } = useAuth();
  const [result, setResult] = useState<{ data: RecommendationResponse<T> } | { error: string } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const request = new AbortController();

    void load(request.signal)
      .then(data => {
        if (!request.signal.aborted) setResult({ data });
      })
      .catch((error: unknown) => {
        if (request.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) void refreshUser();
        setResult({ error: error instanceof ApiError ? error.message : "Please try again." });
      });

    return () => request.abort();
  }, [attempt, load, refreshUser]);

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
    const needsFollowing = emptyReason === "NO_FOLLOWING";
    return (
      <div className="catalogue-state">
        <span className="catalogue-state-icon"><Compass size={22} aria-hidden="true" /></span>
        <h2>{needsHistory ? "Shape your taste" : needsFollowing ? "Follow some players first" : "No new matches yet"}</h2>
        <p>{message ?? "There are no recommendations to show right now."}</p>
        {needsFollowing ? <Link href="/users" className="button button-primary">Find players</Link>
          : needsHistory ? <Link href="/account" className="button button-primary">Choose favourite genres</Link>
          : <Link href="/games" className="button button-primary">Browse games</Link>}
      </div>
    );
  }

  return children(items);
}

function RecommendationGrid({ items }: { items: Array<Card & { percent: number }> }) {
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
            genreLimit={5}
            describedBy={matchId}
          >
            <div className="recommendation-match" id={matchId}>
              <strong>{Math.round(item.percent * 100)}% match</strong>
              <p>{item.explanation}</p>
            </div>
          </GameCard>
        );
      })}
    </div>
  );
}

const TABS = {
  taste: { label: "Games You May Like", intro: "Picked for you from your favourite genres and the games you play and rate." },
  following: { label: "Loved by Players You Follow", intro: "Games the players you follow enjoyed: some that suit your taste, and some to help you discover new genres." },
} as const;

const GROUPS = [
  { kind: "FAMILIAR", title: "Right up your street", intro: "Close to the genres you already enjoy." },
  { kind: "NEW", title: "Try something new", intro: "Genres you have played little or not at all." },
] as const;

export function Recommendations() {
  const { user } = useAuth();
  const [tab, setTab] = useState<keyof typeof TABS>("taste");
  return (
    <section className="container catalogue-page" aria-labelledby="recommendations-title">
      <header className="catalogue-page-heading">
        <h1 id="recommendations-title">Recommendations</h1>
        <p>{TABS[tab].intro}</p>
      </header>
      <div className="social-bar">
        {(["taste", "following"] as const).map(name =>
          <Button key={name} variant={tab === name ? "primary" : "secondary"} aria-pressed={tab === name}
            onClick={() => setTab(name)}>{TABS[name].label}</Button>)}
      </div>
      {user && (tab === "taste"
        ? <RecommendationResults key={user.id} load={getRecommendations}>{items =>
          <RecommendationGrid items={items.map(item => ({ ...item, percent: item.similarity }))} />}</RecommendationResults>
        : <RecommendationResults key={user.id + ":following"} load={getFollowingRecommendations}>{items =>
          GROUPS.map(({ kind, title, intro }) => {
            const group = items.filter(item => item.kind === kind);
            return group.length > 0 && <section key={kind} className="recommendation-group">
              <h2>{title}</h2>
              <p>{intro}</p>
              <RecommendationGrid items={group.map(item => ({ ...item, percent: item.score }))} />
            </section>;
          })}</RecommendationResults>)}
    </section>
  );
}
