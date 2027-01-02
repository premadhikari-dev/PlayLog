import { API_BASE_URL } from "@/lib/api";

export function Avatar({ player, className = "profile-avatar" }: {
  player: { username: string; profileImage?: string | null }; className?: string;
}) {
  return <span className={className} aria-hidden="true">
    {player.profileImage
      // Stored pictures are already small and come from the API, so the Next.js image optimizer adds nothing.
      // eslint-disable-next-line @next/next/no-img-element
      ? <img src={API_BASE_URL + player.profileImage} alt="" />
      : player.username[0].toUpperCase()}
  </span>;
}
