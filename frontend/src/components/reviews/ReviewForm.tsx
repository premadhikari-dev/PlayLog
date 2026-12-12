import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { ApiError } from "@/lib/api";
import { ratingSteps, reviewApi, reviewError, type Review } from "@/lib/reviews";
import { useAuth } from "@/hooks/useAuth";

export function ReviewForm({ game, existing, changed }: {
  game: number; existing: Review | null; changed: (notice: string) => void;
}) {
  const [rating, setRating] = useState(existing?.rating.toString() ?? "");
  const [content, setContent] = useState(existing?.content ?? "");
  const [spoiler, setSpoiler] = useState(existing?.containsSpoilers ?? false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const { refreshUser } = useAuth();

  async function write(remove: boolean) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      if (remove && existing) {
        await reviewApi.remove(existing.id);
        changed("Your review was deleted.");
      } else {
        await reviewApi.save(game, existing?.id, { rating: Number(rating), content: content.trim(), containsSpoilers: spoiler });
        changed(existing ? "Your changes were saved." : "Your rating was published.");
      }
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) await refreshUser();
      if (cause instanceof ApiError && (cause.status === 409 || cause.code === "REVIEW_NOT_FOUND")) {
        changed(cause.message);
      } else setError(reviewError(cause));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    void write(false);
  }
  return <form onSubmit={submit} className="review-form">
    <fieldset disabled={busy}>
      <legend>{existing ? "Edit your review" : "Write a review"}</legend>
      <label>Your rating
        <select required value={rating} onChange={e => setRating(e.target.value)}>
          <option value="" disabled>Select a rating</option>
          {ratingSteps.map(n => <option key={n} value={n}>{n.toFixed(1)} / 5</option>)}
        </select>
      </label>
      <label>Review text (optional)
        <textarea maxLength={10000} rows={4} value={content} onChange={e => setContent(e.target.value)} />
      </label>
      <label className="spoiler-check"><input type="checkbox" checked={spoiler} onChange={e => setSpoiler(e.target.checked)} /> Contains spoilers</label>
      {error && <p role="alert">{error}</p>}
      {confirm ? <div className="review-buttons">
        <span>Delete your rating and review?</span>
        <Button type="button" variant="secondary" onClick={() => void write(true)}>Confirm delete</Button>
        <Button type="button" variant="quiet" onClick={() => setConfirm(false)}>Cancel</Button>
      </div> : <div className="review-buttons">
        <Button type="submit">{busy ? "Saving…" : existing ? "Save changes" : "Publish rating"}</Button>
        {existing && <Button variant="quiet" type="button" onClick={() => setConfirm(true)}>Delete review</Button>}
      </div>}
    </fieldset>
  </form>;
}
