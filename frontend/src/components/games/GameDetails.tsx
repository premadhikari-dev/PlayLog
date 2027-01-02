"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarDays, ExternalLink, Gamepad2, Globe2, Monitor, Star } from "lucide-react";
import { GameImage } from "@/components/games/GameImage";
import { GameReviews } from "@/components/reviews/GameReviews";
import { LibraryGameActions } from "@/components/library/LibraryGameActions";
import { ApiError } from "@/lib/api";
import { gameDescription, formatReleaseDate, rawgItemLabel, rawgWebsite } from "@/lib/game-format";
import { getGameDetails } from "@/lib/games";
import type { Game } from "@/types/games";

function GameDetailsSkeleton() {
  return (
    <section className="container game-detail-page" aria-label="Loading game details" aria-busy="true">
      <Link className="back-link" href="/games"><ArrowLeft size={16} /> Back to games</Link>
      <div className="game-detail-skeleton">
        <span className="game-detail-art-skeleton" />
        <div className="game-detail-skeleton-copy">
          <span className="skeleton-line skeleton-tag" />
          <span className="skeleton-line skeleton-heading" />
          <span className="skeleton-line skeleton-copy" />
          <span className="skeleton-line skeleton-copy" />
          <span className="skeleton-line skeleton-copy short" />
        </div>
      </div>
    </section>
  );
}

function ItemList({ title, values, icon }: { title: string; values: unknown[] | undefined; icon: ReactNode }) {
  const names = values?.map(rawgItemLabel).filter((value): value is string => Boolean(value)) ?? [];
  if (names.length === 0) return null;
  return (
    <div className="detail-meta-row">
      <span className="detail-meta-label">{icon}{title}</span>
      <span className="detail-meta-value">{names.join(", ")}</span>
    </div>
  );
}

export function GameDetails({ rawgId }: { rawgId: string }) {
  const [state, setState] = useState<
    | { id: string; status: "loading" }
    | { id: string; status: "not-found" }
    | { id: string; status: "success"; game: Game }
    | { id: string; status: "error"; message: string }
  >({ id: "", status: "loading" });
  const id = Number(rawgId);
  const validId = /^[1-9]\d*$/.test(rawgId) && Number.isSafeInteger(id) && id <= 2_147_483_647;
  const currentState = state.id === rawgId
    ? state
    : !validId
      ? { id: rawgId, status: "not-found" as const }
      : { id: rawgId, status: "loading" as const };

  useEffect(() => {
    if (!validId) return;

    const controller = new AbortController();

    void getGameDetails(id, controller.signal)
      .then((game) => setState({ id: rawgId, status: "success", game }))
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        if (cause instanceof ApiError && cause.status === 404) {
          setState({ id: rawgId, status: "not-found" });
        } else {
          setState({
            id: rawgId,
            status: "error",
            message: cause instanceof Error ? cause.message : "Game details could not be loaded.",
          });
        }
      });

    return () => controller.abort();
  }, [id, rawgId, validId]);

  if (currentState.status === "loading") return <GameDetailsSkeleton />;

  if (currentState.status === "not-found") {
    return (
      <section className="container game-detail-state">
        <span className="catalogue-state-icon"><Gamepad2 size={24} /></span>
        <span className="eyebrow">GAME NOT FOUND</span>
        <h1>That game isn&apos;t in the catalogue.</h1>
        <p>Try another game or return to the catalogue to keep exploring.</p>
        <Link className="button button-primary" href="/games">Back to games <ArrowLeft size={16} /></Link>
      </section>
    );
  }

  if (currentState.status === "error") {
    return (
      <section className="container game-detail-state" role="alert">
        <span className="catalogue-state-icon"><Gamepad2 size={24} /></span>
        <span className="eyebrow">CATALOGUE UNAVAILABLE</span>
        <h1>We couldn&apos;t load this game.</h1>
        <p>{currentState.message}</p>
        <Link className="button button-secondary" href="/games">Return to games <ArrowLeft size={16} /></Link>
      </section>
    );
  }

  const game = currentState.game;
  const description = gameDescription(game.description);
  const website = rawgWebsite(game.website);
  const releaseDate = formatReleaseDate(game.released);

  return (
    <article className="container game-detail-page">
      <Link className="back-link" href="/games"><ArrowLeft size={16} /> Back to games</Link>

      <header className="game-detail-hero">
        <GameImage game={game} alt={`Artwork for ${game.name}`} className="game-detail-art" eager />
        <span className="game-detail-shade" />
        <div className="game-detail-heading">
          <span className="eyebrow"><span className="eyebrow-dot" /> GAME DETAILS</span>
          <h1>{game.name}</h1>
          <div className="game-detail-summary">
            {releaseDate ? <span><CalendarDays size={15} /> {releaseDate}</span> : null}
            {typeof game.rating === "number" && game.rating > 0 ? (
              <span className="detail-rating"><Star size={15} fill="currentColor" /> {game.rating.toFixed(1)} <small>RAWG rating</small></span>
            ) : null}
            {typeof game.metacritic === "number" ? <span className="metacritic-score">Metacritic <strong>{game.metacritic}</strong></span> : null}
          </div>
        </div>
      </header>

      <div className="game-detail-layout">
        <section className="game-detail-main" aria-labelledby="about-game-title">
          {game.genres?.length ? (
            <div className="detail-genre-list" aria-label="Genres">
              {game.genres.map((genre) => <span className="genre-tag" key={genre.name}>{genre.name}</span>)}
            </div>
          ) : null}
          {description ? (
            <div className="game-description-section">
              <span className="eyebrow">THE STORY</span>
              <h2 id="about-game-title">About the game</h2>
              <p>{description}</p>
            </div>
          ) : null}
        </section>

        <aside className="game-detail-sidebar" aria-label="Game information">
          <div className="game-info-card">
            <span className="eyebrow">AT A GLANCE</span>
            {releaseDate ? <div className="detail-meta-row"><span className="detail-meta-label"><CalendarDays size={15} /> Released</span><span className="detail-meta-value">{releaseDate}</span></div> : null}
            {game.genres?.length ? <div className="detail-meta-row"><span className="detail-meta-label"><Gamepad2 size={15} /> Genres</span><span className="detail-meta-value">{game.genres.map((genre) => genre.name).join(", ")}</span></div> : null}
            <ItemList title="Platforms" values={game.platforms} icon={<Monitor size={15} />} />
            <ItemList title="Developers" values={game.developers} icon={<Gamepad2 size={15} />} />
            <ItemList title="Publishers" values={game.publishers} icon={<Gamepad2 size={15} />} />
            {website ? (
              <a className="official-website-link" href={website} target="_blank" rel="noreferrer noopener">
                <span><Globe2 size={15} /> Official website</span><ExternalLink size={14} aria-hidden="true" />
              </a>
            ) : null}
            {!releaseDate && !game.genres?.length && !game.platforms?.length && !game.developers?.length && !game.publishers?.length && !website ? (
              <p className="detail-empty-meta">Additional details aren&apos;t available for this game yet.</p>
            ) : null}
          </div>
          <LibraryGameActions key={game.id} rawgGameId={game.id} gameTitle={game.name} />
          <p className="rawg-attribution">Game information provided by <a href="https://rawg.io" target="_blank" rel="noreferrer noopener">RAWG</a>.</p>
        </aside>
      </div>
      <GameReviews key={game.id} game={game.id} />
    </article>
  );
}

export { GameDetailsSkeleton };
