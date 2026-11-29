"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BookmarkPlus, Check, LoaderCircle, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { useAuth } from "@/hooks/useAuth";
import { ApiError } from "@/lib/api";
import {
  addGameToLibrary,
  findLibraryEntry,
  libraryStatusLabel,
  removeGameFromLibrary,
  updateLibraryGameStatus,
} from "@/lib/library";
import { LIBRARY_STATUSES, type LibraryEntry, type LibraryStatus } from "@/types/library";

export function LibraryGameActions({ rawgGameId, gameTitle }: { rawgGameId: number; gameTitle: string }) {
  const { user, isLoading: authLoading, refreshUser } = useAuth();
  const [entry, setEntry] = useState<LibraryEntry | null>(null);
  const [selectedStatus, setSelectedStatus] = useState<LibraryStatus>("WANT_TO_PLAY");
  const [loadedLookup, setLoadedLookup] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  const [message, setMessage] = useState<{ text: string; kind: "success" | "error" } | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const lookupKey = user ? `${user.id}:${rawgGameId}:${retryKey}` : null;
  const loadingEntry = Boolean(user && loadedLookup !== lookupKey);

  useEffect(() => {
    if (authLoading) return;
    if (!user || !lookupKey) return;

    const controller = new AbortController();
    void findLibraryEntry(rawgGameId, controller.signal)
      .then((found) => {
        if (controller.signal.aborted) return;
        setEntry(found);
        setSelectedStatus(found?.status ?? "WANT_TO_PLAY");
        setLoadError(null);
        setMessage(null);
        setLoadedLookup(lookupKey);
      })
      .catch(async (error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) {
          await refreshUser();
          setLoadError("Your session expired. Sign in again to manage your library.");
          setLoadedLookup(lookupKey);
          return;
        }
        setLoadError(error instanceof Error ? error.message : "Your library status could not be checked.");
        setLoadedLookup(lookupKey);
      })
      ;

    return () => controller.abort();
  }, [authLoading, lookupKey, rawgGameId, refreshUser, user]);

  function notifyLibraryChanged() {
    window.dispatchEvent(new Event("playlog:library-change"));
  }

  async function handleError(error: unknown): Promise<void> {
    if (error instanceof ApiError && error.status === 401) {
      await refreshUser();
      setMessage({ text: "Your session expired. Sign in again to manage your library.", kind: "error" });
      return;
    }
    setMessage({ text: error instanceof Error ? error.message : "The library could not be updated.", kind: "error" });
  }

  async function handleAdd() {
    setBusy(true);
    setMessage(null);
    try {
      const added = await addGameToLibrary(rawgGameId, selectedStatus);
      setEntry(added);
      setSelectedStatus(added.status);
      setMessage({ text: `${gameTitle} was added to your library.`, kind: "success" });
      notifyLibraryChanged();
    } catch (error) {
      if (error instanceof ApiError && error.code === "ALREADY_IN_LIBRARY") {
        try {
          const existing = await findLibraryEntry(rawgGameId);
          if (existing) {
            setEntry(existing);
            setSelectedStatus(existing.status);
            setMessage({ text: "This game is already in your library. Its current status is shown below.", kind: "success" });
            return;
          }
        } catch (lookupError) {
          await handleError(lookupError);
          return;
        }
      }
      await handleError(error);
    } finally {
      setBusy(false);
    }
  }

  async function handleStatusUpdate() {
    setBusy(true);
    setMessage(null);
    try {
      const updated = await updateLibraryGameStatus(rawgGameId, selectedStatus);
      setEntry(updated);
      setSelectedStatus(updated.status);
      setMessage({ text: `Status updated to ${libraryStatusLabel(updated.status)}.`, kind: "success" });
      notifyLibraryChanged();
    } catch (error) {
      await handleError(error);
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove() {
    setBusy(true);
    setMessage(null);
    try {
      await removeGameFromLibrary(rawgGameId);
      setEntry(null);
      setSelectedStatus("WANT_TO_PLAY");
      setConfirmRemoval(false);
      setMessage({ text: `${gameTitle} was removed from your library.`, kind: "success" });
      notifyLibraryChanged();
    } catch (error) {
      await handleError(error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="library-action-card" aria-labelledby="library-action-title">
      <div className="library-action-heading">
        <span className="library-action-icon" aria-hidden="true"><BookmarkPlus size={17} /></span>
        <div>
          <span className="eyebrow">YOUR GAME LOG</span>
          <h2 id="library-action-title">My Library</h2>
        </div>
      </div>

      {authLoading ? (
        <p className="library-action-note"><Spinner label="Checking your session" /> Checking your session…</p>
      ) : !user ? (
        <div className="library-action-guest">
          <p>Sign in to save this game and track your progress.</p>
          <Link className="button button-primary button-small" href="/login">Log in to Playlog</Link>
        </div>
      ) : loadingEntry ? (
        <p className="library-action-note"><Spinner label="Checking your library" /> Checking your library…</p>
      ) : loadError ? (
        <div className="library-action-guest" role="alert">
          <p>{loadError}</p>
          <Button size="small" variant="secondary" onClick={() => setRetryKey((value) => value + 1)}>Try again</Button>
        </div>
      ) : (
        <>
          {entry ? (
            <div className="library-action-current">
              <p className="library-current-status"><Check size={15} /> In your library as <strong>{libraryStatusLabel(entry.status)}</strong></p>
              <label className="library-action-select">
                <span>Change status</span>
                <select value={selectedStatus} onChange={(event) => setSelectedStatus(event.target.value as LibraryStatus)} disabled={busy}>
                  {LIBRARY_STATUSES.map((status) => <option value={status} key={status}>{libraryStatusLabel(status)}</option>)}
                </select>
              </label>
              {selectedStatus !== entry.status ? (
                <Button size="small" onClick={handleStatusUpdate} disabled={busy}>
                  {busy ? <LoaderCircle className="library-spinning" size={15} /> : null}
                  Update status
                </Button>
              ) : null}
              {!confirmRemoval ? (
                <Button size="small" variant="quiet" className="library-remove-trigger" onClick={() => setConfirmRemoval(true)} disabled={busy}>
                  <Trash2 size={15} /> Remove from library
                </Button>
              ) : (
                <div className="library-remove-confirm" role="group" aria-labelledby="library-remove-confirm-title">
                  <p id="library-remove-confirm-title">Remove {gameTitle} from your library?</p>
                  <div>
                    <Button size="small" variant="quiet" onClick={() => setConfirmRemoval(false)} disabled={busy}>Keep game</Button>
                    <button className="button button-small library-danger-button" type="button" onClick={handleRemove} disabled={busy}>
                      {busy ? <LoaderCircle className="library-spinning" size={15} /> : <Trash2 size={14} />}
                      Remove
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="library-action-current">
              <p className="library-action-note">Keep your playing history in one place.</p>
              <label className="library-action-select">
                <span>Add with status</span>
                <select value={selectedStatus} onChange={(event) => setSelectedStatus(event.target.value as LibraryStatus)} disabled={busy}>
                  {LIBRARY_STATUSES.map((status) => <option value={status} key={status}>{libraryStatusLabel(status)}</option>)}
                </select>
              </label>
              <Button size="small" onClick={handleAdd} disabled={busy}>
                {busy ? <LoaderCircle className="library-spinning" size={15} /> : <BookmarkPlus size={15} />}
                Add to library
              </Button>
            </div>
          )}
          {message ? <p className={`library-action-message ${message.kind}`} role={message.kind === "error" ? "alert" : "status"}>{message.text}</p> : null}
        </>
      )}
    </section>
  );
}
