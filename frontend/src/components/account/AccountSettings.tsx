"use client";

import { useState, type FormEvent } from "react";
import { Avatar } from "@/components/social/Avatar";
import { Read } from "@/components/social/Shared";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { useAuth } from "@/hooks/useAuth";
import { ApiError } from "@/lib/api";
import { changePassword, removeAvatar, updateProfile, uploadAvatar } from "@/lib/profile";
import type { UserProfile } from "@/types/auth";
import { GenrePicker } from "./GenrePicker";
import "./account.css";

/** Runs one save at a time and keeps its result beside the form that caused it. */
function useSave() {
  const { refreshUser } = useAuth();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ error?: string; done?: string }>({});
  async function save(task: () => Promise<unknown>, done: string) {
    setBusy(true);
    setResult({});
    try {
      await task();
      await refreshUser();
      setResult({ done });
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) await refreshUser();
      setResult({ error: error instanceof ApiError && error.details.length ? error.details.map(({ message }) => message).join(" ")
        : error instanceof Error ? error.message : "Could not save. Please try again." });
      return false;
    } finally { setBusy(false); }
  }
  return { busy, save, message: result.error ? <p className="form-error" role="alert">{result.error}</p>
    : <p className="settings-done" role="status">{result.done}</p> };
}

function PictureForm({ user }: { user: UserProfile }) {
  const { busy, save, message } = useSave();
  return <section className="settings-section">
    <h2>Profile picture</h2>
    <div className="settings-picture">
      <Avatar player={user} className="account-avatar" />
      <label className="settings-upload">
        <span className="field-label">Choose a picture</span>
        <input type="file" accept="image/*" disabled={busy} onChange={event => {
          const input = event.currentTarget;
          const file = input.files?.[0];
          if (file) void save(() => uploadAvatar(file), "Picture updated.").finally(() => { input.value = ""; });
        }} />
      </label>
      {user.profileImage && <Button size="small" variant="secondary" disabled={busy}
        onClick={() => save(removeAvatar, "Picture removed.")}>Remove</Button>}
    </div>
    {message}
  </section>;
}

function DetailsForm({ user, savedGenres }: { user: UserProfile; savedGenres: string[] }) {
  const { busy, save, message } = useSave();
  const [name, setName] = useState(user.username);
  const [bio, setBio] = useState(user.bio ?? "");
  const [genres, setGenres] = useState(savedGenres);
  return <form className="settings-section" onSubmit={event => {
    event.preventDefault();
    void save(() => updateProfile({ name, bio, genres }), "Profile saved.");
  }}>
    <h2>Profile details</h2>
    <TextField id="settings-name" label="Username" value={name} maxLength={32} required autoComplete="username"
      onChange={event => setName(event.target.value)} />
    <label className="field-group">
      <span className="field-label">About me</span>
      <textarea value={bio} maxLength={500} rows={4} placeholder="Tell other players what you enjoy"
        onChange={event => setBio(event.target.value)} />
    </label>
    <GenrePicker value={genres} onChange={setGenres} />
    {message}
    <Button type="submit" disabled={busy}>Save profile</Button>
  </form>;
}

function PasswordForm({ user }: { user: UserProfile }) {
  const { busy, save, message } = useSave();
  const [mismatch, setMismatch] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const newPassword = String(data.get("new"));
    const differs = newPassword !== data.get("confirm");
    setMismatch(differs);
    if (!differs && await save(() => changePassword({ currentPassword: String(data.get("current")), newPassword }), "Password changed.")) form.reset();
  }
  return <form className="settings-section" onSubmit={submit}>
    <h2>Change password</h2>
    {/* Lets password managers update the right login. */}
    <input type="text" name="username" autoComplete="username" value={user.email} readOnly hidden />
    <TextField id="settings-current-password" name="current" label="Current password" type="password" required autoComplete="current-password" />
    <TextField id="settings-new-password" name="new" label="New password" type="password" required minLength={8} maxLength={72} autoComplete="new-password" />
    <TextField id="settings-confirm-password" name="confirm" label="Confirm new password" type="password" required autoComplete="new-password"
      error={mismatch ? "Passwords do not match." : undefined} />
    {message}
    <Button type="submit" disabled={busy}>Change password</Button>
  </form>;
}

export function AccountSettings({ user }: { user: UserProfile }) {
  return <>
    <PictureForm user={user} />
    <Read<{ favouriteGenres: string[] }> path={"/users/" + user.id}>{({ favouriteGenres }) =>
      <DetailsForm user={user} savedGenres={favouriteGenres} />}</Read>
    <PasswordForm user={user} />
  </>;
}
