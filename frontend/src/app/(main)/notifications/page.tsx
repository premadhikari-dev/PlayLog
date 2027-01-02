import { ProtectedOnly } from "@/components/auth/RouteGuard";
import { Inbox } from "@/components/social/Notifications";

export default function NotificationsPage() {
  return <ProtectedOnly><Inbox /></ProtectedOnly>;
}
