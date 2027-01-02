"use client";

import Link from "next/link";
import { GameImage } from "@/components/games/GameImage";
import { libraryStatusLabel } from "@/lib/library";
import type { LibraryStatus } from "@/types/library";
import type { Page } from "./Shared";

export type PlayerGame = { gameId: number; title: string; coverImage: string | null; status: LibraryStatus; updatedAt: string };
export type PlayerGamesPage = Page<PlayerGame>;

export function PlayerGameTiles({ games }: { games: PlayerGame[] }) {
  return <ul className="player-games">
    {games.map(game => <li key={game.gameId}>
      <Link href={"/games/" + game.gameId}>
        <GameImage game={{ name: game.title, background_image: game.coverImage }} alt="" />
        <span>{game.title}</span>
      </Link>
      <small>{libraryStatusLabel(game.status)} · {new Date(game.updatedAt).toLocaleDateString(undefined, { dateStyle: "medium" })}</small>
    </li>)}
  </ul>;
}
