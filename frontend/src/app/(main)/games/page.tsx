import { Suspense } from "react";
import { CatalogueResultsSkeleton, GamesCatalogue } from "@/components/games/GamesCatalogue";

export default function GamesPage() {
  return (
    <Suspense fallback={<CatalogueResultsSkeleton />}>
      <GamesCatalogue />
    </Suspense>
  );
}
