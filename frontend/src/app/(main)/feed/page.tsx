import { ProtectedOnly } from "@/components/auth/RouteGuard";
import { Feed } from "@/components/social/Feed";

export default function FeedPage() {
  return <ProtectedOnly><Feed /></ProtectedOnly>;
}
