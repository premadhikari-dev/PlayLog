import { ProtectedOnly } from "@/components/auth/RouteGuard";
import { Players } from "@/components/social/Players";

export default function PlayersPage() {
  return <ProtectedOnly><Players /></ProtectedOnly>;
}
