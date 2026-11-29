"use client";

import { useEffect, useId, useState, type FocusEvent, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Search, X } from "lucide-react";
import { ApiError } from "@/lib/api";
import { searchGames } from "@/lib/games";
import type { Game } from "@/types/games";
import { GameImage } from "./GameImage";

type GameSearchBarProps = {
  defaultValue?: string;
  value?: string;
  placeholder?: string;
  showSuggestions?: boolean;
  onValueChange?: (value: string) => void;
  onSearch?: (value: string) => void;
};

export function GameSearchBar({
  defaultValue = "",
  value: controlledValue,
  placeholder = "Search games, genres, worlds...",
  showSuggestions = false,
  onValueChange,
  onSearch,
}: GameSearchBarProps) {
  const router = useRouter();
  const inputId = useId();
  const [internalValue, setInternalValue] = useState(defaultValue);
  const [focused, setFocused] = useState(false);
  const [suggestionState, setSuggestionState] = useState<{
    query: string;
    status: "loading" | "success" | "error";
    games?: Game[];
    message?: string;
  } | null>(null);
  const value = controlledValue ?? internalValue;

  useEffect(() => {
    const query = value.trim();
    if (!showSuggestions || query.length < 2) return;

    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      setSuggestionState({ query, status: "loading" });
      void searchGames(query, { page: 1, pageSize: 5 }, controller.signal)
        .then((page) => setSuggestionState({ query, status: "success", games: page.results }))
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          setSuggestionState({
            query,
            status: "error",
            message: error instanceof ApiError ? error.message : "Search is unavailable right now.",
          });
        });
    }, 320);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [showSuggestions, value]);

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = value.trim();
    if (!query) return;
    onSearch?.(query);
    if (!onSearch) router.push(`/games?search=${encodeURIComponent(query)}`);
    setFocused(false);
  };

  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    const nextTarget = event.relatedTarget as Node | null;
    if (!nextTarget || !event.currentTarget.contains(nextTarget)) setFocused(false);
  };

  const query = value.trim();
  const currentSuggestionState = suggestionState?.query === query ? suggestionState : null;
  const loading = currentSuggestionState?.status === "loading" || currentSuggestionState === null;
  const suggestions = currentSuggestionState?.games ?? [];
  const suggestionError = currentSuggestionState?.status === "error" ? currentSuggestionState.message : "";
  const hasSuggestionsPanel = showSuggestions && focused && query.length >= 2;

  return (
    <div className="game-search-wrap" onBlur={handleBlur}>
      <form className="game-search" role="search" onSubmit={handleSearch}>
        <label className="sr-only" htmlFor={inputId}>Search the game catalogue</label>
        <Search size={19} aria-hidden="true" />
        <input
          id={inputId}
          type="search"
          value={value}
          placeholder={placeholder}
          autoComplete="off"
          role={showSuggestions ? "combobox" : undefined}
          aria-autocomplete={showSuggestions ? "list" : "none"}
          aria-controls={showSuggestions ? `${inputId}-suggestions` : undefined}
          aria-expanded={showSuggestions ? hasSuggestionsPanel : undefined}
          aria-haspopup={showSuggestions ? "listbox" : undefined}
          onFocus={() => setFocused(true)}
          onChange={(event) => {
            if (controlledValue === undefined) setInternalValue(event.target.value);
            onValueChange?.(event.target.value);
          }}
        />
        {value ? (
          <button
            className="game-search-clear"
            type="button"
            aria-label="Clear search"
            onClick={() => { if (controlledValue === undefined) setInternalValue(""); onValueChange?.(""); }}
          ><X size={17} /></button>
        ) : null}
        <button className="game-search-submit" type="submit" aria-label="Search games">
          <span>Search</span><ArrowRight size={16} aria-hidden="true" />
        </button>
      </form>

      {hasSuggestionsPanel ? (
        <div className="search-suggestions" id={`${inputId}-suggestions`} role="listbox" aria-label="Matching games">
          {loading ? <p className="suggestion-message" role="status">Searching games…</p> : null}
          {!loading && suggestionError ? <p className="suggestion-message" role="status">{suggestionError}</p> : null}
          {!loading && !suggestionError && suggestions.length === 0 ? (
            <p className="suggestion-message">No games found yet. Press Enter to see catalogue results.</p>
          ) : null}
          {!loading && suggestions.map((game) => (
            <Link
              className="search-suggestion"
              href={`/games/${game.id}`}
              key={game.id}
              role="option"
              aria-selected="false"
              onClick={() => setFocused(false)}
            >
              <GameImage game={game} alt="" className="suggestion-image" />
              <span className="search-suggestion-name">{game.name}</span>
              {game.released ? <span className="search-suggestion-date">{game.released.slice(0, 4)}</span> : null}
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}
