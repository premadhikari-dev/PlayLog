import type { Metadata } from "next";
import { ProtectedOnly } from "@/components/auth/RouteGuard";
import { LibraryDashboard } from "@/components/library/LibraryDashboard";

export const metadata: Metadata = {
  title: "My Library | Playlog",
  description: "Track the games you are playing, have finished, and want to play.",
};

export default function LibraryPage() {
  return <ProtectedOnly><LibraryDashboard /></ProtectedOnly>;
}
