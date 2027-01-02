"use client";

import { Search } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { Avatar } from "./Avatar";
import { Pager, PlayerLink, Read, type Page, type Player } from "./Shared";

type PlayerCard = Player & { gamesPlayed: number; reviews: number };

function PlayerRow({ player, rank }: { player: PlayerCard; rank?: number }) {
  return <li className="social-row player-row">
    {rank && <strong className="player-rank">{rank}</strong>}
    <Avatar player={player} />
    <PlayerLink player={player} />
    <span>{player.gamesPlayed} {player.gamesPlayed === 1 ? "game" : "games"} played</span>
    <span>{player.reviews} {player.reviews === 1 ? "review" : "reviews"}</span>
  </li>;
}

export function Players() {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  return <section className="social-page">
    <h1>Players</h1>
    <p>See who has played the most, or search for any player</p>
    <form role="search" onSubmit={event => {
      event.preventDefault();
      setQuery(String(new FormData(event.currentTarget).get("q")).trim());
      setPage(1);
    }}>
      <TextField id="player-search" name="q" type="search" label="Username" placeholder="Search by username" maxLength={32}
        autoComplete="off" leadingIcon={<Search size={17} />} />
      <div className="social-bar"><Button type="submit">Search players</Button></div>
    </form>
    {!query ? <Read<{ items: PlayerCard[] }> path="/users/top">{({ items }) => <>
      <h2>Top players</h2>
      {items.length ? <ol className="player-list">{items.map((player, i) => <PlayerRow key={player.id} player={player} rank={i + 1} />)}</ol>
        : <p>No games played yet.</p>}
    </>}</Read>
    : <Read<Page<PlayerCard>> path={"/users?q=" + encodeURIComponent(query) + "&page=" + page}>{data => <>
      <h2>Search results</h2>
      <ul className="player-list">{data.items.map(player => <PlayerRow key={player.id} player={player} />)}</ul>
      {!data.items.length && <p>No players found.</p>}
      <Pager page={page} next={page < data.pagination.totalPages} change={setPage} />
    </>}</Read>}
  </section>;
}
