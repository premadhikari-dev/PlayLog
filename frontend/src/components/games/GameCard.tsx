import Link from "next/link";
import { ArrowUpRight, CalendarDays, Star } from "lucide-react";
import type { ReactNode } from "react";
import { formatReleaseDate } from "@/lib/game-format";
import type { Game } from "@/types/games";
import { GameImage } from "./GameImage";

type CardGame = Pick<Game, "id" | "name" | "released" | "background_image" | "rating"> & {
  genres?: { id: string | number; name: string }[];
};

export function GameCard({ game, children, describedBy, genreLimit = 2 }: {
  game: CardGame;
  children?: ReactNode;
  describedBy?: string;
  genreLimit?: number;
}) {
  const releaseDate = formatReleaseDate(game.released);

  return (
    <Link className="game-card" href={`/games/${game.id}`} aria-label={`View ${game.name} details`} aria-describedby={describedBy}>
      <GameImage game={game} className="game-card-image" />
      <div className="game-card-content">
        <div className="game-card-title-row">
          <h3>{game.name}</h3>
          <ArrowUpRight className="game-card-open" size={16} aria-hidden="true" />
        </div>
        <div className="game-card-meta">
          {releaseDate ? <span><CalendarDays size={13} aria-hidden="true" /> {releaseDate}</span> : null}
          {typeof game.rating === "number" && game.rating > 0 ? (
            <span className="game-rating"><Star size={13} fill="currentColor" aria-hidden="true" /> {game.rating.toFixed(1)}</span>
          ) : null}
        </div>
        {game.genres?.length ? (
          <div className="game-card-genres" aria-label="Genres">
            {game.genres.slice(0, genreLimit).map((genre) => <span className="genre-tag" key={genre.name}>{genre.name}</span>)}
          </div>
        ) : null}
        {children}
      </div>
    </Link>
  );
}

export function GameCardSkeleton({ index }: { index: number }) {
  return (
    <div className="game-card game-card-skeleton" aria-hidden="true" style={{ animationDelay: `${index * 45}ms` }}>
      <div className="game-image-skeleton" />
      <div className="game-card-content">
        <span className="skeleton-line skeleton-title" />
        <span className="skeleton-line skeleton-meta" />
        <span className="skeleton-line skeleton-tag" />
      </div>
    </div>
  );
}

export function GameGrid({ games, loading = false, skeletonCount = 8 }: {
  games: Game[];
  loading?: boolean;
  skeletonCount?: number;
}) {
  if (loading) {
    return (
      <div className="game-grid" aria-label="Loading games" aria-busy="true">
        {Array.from({ length: skeletonCount }, (_, index) => <GameCardSkeleton index={index} key={index} />)}
      </div>
    );
  }

  return <div className="game-grid">{games.map((game) => <GameCard game={game} key={game.id} />)}</div>;
}
