import { GameDetails } from "@/components/games/GameDetails";

export default async function GameDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <GameDetails rawgId={id} />;
}
