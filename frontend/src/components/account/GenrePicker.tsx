"use client";

import { Read } from "@/components/social/Shared";

type Options = { genres: string[]; minimum: number };

export function GenrePicker({ value, onChange, error }: {
  value: string[]; onChange: (genres: string[]) => void; error?: string;
}) {
  return <fieldset className="genre-picker" aria-describedby="genre-picker-status">
    <legend className="field-label">Favourite genres</legend>
    <Read<Options> path="/profile/genre-options">{({ genres, minimum }) => <>
      <p id="genre-picker-status" role="status">
        {value.length < minimum ? `Pick at least ${minimum} to shape your recommendations. ${value.length} selected.` : `${value.length} selected`}
      </p>
      <div className="genre-options">{genres.map(genre => <label key={genre}>
        <input type="checkbox" checked={value.includes(genre)}
          onChange={event => onChange(event.target.checked ? [...value, genre] : value.filter(name => name !== genre))} />
        <span>{genre}</span>
      </label>)}</div>
    </>}</Read>
    {error && <p className="field-error" role="alert">{error}</p>}
  </fieldset>;
}
