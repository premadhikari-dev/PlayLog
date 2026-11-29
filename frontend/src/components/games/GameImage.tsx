"use client";

import { useState } from "react";
import { Gamepad2 } from "lucide-react";
import { gameImageUrl } from "@/lib/game-format";
import type { Game } from "@/types/games";

type GameImageProps = {
  game: Pick<Game, "background_image" | "name">;
  alt?: string;
  className?: string;
  eager?: boolean;
};

export function GameImage({ game, alt, className = "", eager = false }: GameImageProps) {
  const imageUrl = gameImageUrl(game);
  const imageAlt = alt ?? `Artwork for ${game.name}`;

  return (
    <div className={`game-image ${className}`}>
      {imageUrl ? <ImageContent key={imageUrl} imageUrl={imageUrl} alt={imageAlt} eager={eager} /> : <GameImageFallback alt={imageAlt} />}
    </div>
  );
}

function ImageContent({ imageUrl, alt, eager }: { imageUrl: string; alt: string; eager: boolean }) {
  const [failed, setFailed] = useState(false);
  return failed ? <GameImageFallback alt={alt} /> : (
        // RAWG image URLs are served directly from its HTTPS media host.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imageUrl}
          alt={alt}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          onError={() => setFailed(true)}
        />
  );
}

function GameImageFallback({ alt }: { alt: string }) {
  return (
    <span className="game-image-fallback" aria-hidden={alt ? undefined : "true"}>
      <Gamepad2 size={30} strokeWidth={1.3} />
      {alt ? <span className="sr-only">{alt}</span> : null}
    </span>
  );
}
