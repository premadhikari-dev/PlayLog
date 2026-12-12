import type { Metadata } from "next";
import { ProtectedOnly } from "@/components/auth/RouteGuard";
import { Recommendations } from "@/components/games/Recommendations";

export const metadata: Metadata = {
  title: "Recommendations | Playlog",
  description: "Discover games that share genres with the games you play and rate.",
};

export default function RecommendationsPage() {
  return <ProtectedOnly><Recommendations /></ProtectedOnly>;
}
