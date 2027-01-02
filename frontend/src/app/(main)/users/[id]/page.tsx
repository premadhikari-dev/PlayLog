import { Profile } from "@/components/social/Profile";

export default async function PlayerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Profile key={id} id={id} />;
}
