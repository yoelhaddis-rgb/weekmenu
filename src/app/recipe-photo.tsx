import Image from "next/image";
import { recipeImageUrl } from "@/lib/recipe-images";

/**
 * De AI-foto van een recept met het label "AI-afbeelding". Alle plekken die een receptfoto tonen gebruiken dit, zodat het
 * label overal meekomt (op de kaart en de grote foto als pil op de foto, bij het miniatuur eronder). Zonder foto tonen we
 * een neutraal vlak en geen label.
 */
export function RecipePhoto({
  id,
  name,
  size,
  priority = false,
  decorative = false,
  transitionName,
}: {
  id: string;
  name: string;
  size: "thumb" | "card" | "large";
  /** Alleen voor foto's boven de vouw (LCP); niet voor alle foto's. */
  priority?: boolean;
  /** De foto staat in een link met dezelfde naam: lege alt, zodat de naam niet dubbel wordt voorgelezen. */
  decorative?: boolean;
  /** Naam voor de gedeelde View Transition (kaartfoto naar receptfoto). */
  transitionName?: string;
}) {
  const src = recipeImageUrl(id);
  const alt = decorative ? "" : `${name} (AI-afbeelding)`;

  if (size === "thumb") {
    return (
      <span className="block w-[72px] shrink-0">
        <span className="block size-[72px] overflow-hidden rounded-lg bg-sage">
          {src && <Image src={src} alt={alt} width={72} height={72} className="size-[72px] object-cover" />}
        </span>
        {src && <span className="mt-0.5 block text-center text-[10px]/3 text-soft">AI-afbeelding</span>}
      </span>
    );
  }

  const large = size === "large";
  return (
    <span
      data-recipe-photo=""
      style={transitionName ? { viewTransitionName: transitionName } : undefined}
      className={`relative block overflow-hidden bg-sage ${large ? "aspect-square w-full max-w-[420px] rounded-2xl" : "aspect-[4/3] w-full"}`}
    >
      {src && (
        <Image
          src={src}
          alt={alt}
          fill
          sizes={large ? "(max-width: 640px) 100vw, 420px" : "(max-width: 640px) 50vw, 240px"}
          priority={large || priority}
          className="object-cover"
        />
      )}
      {src && (
        <span className="absolute bottom-1.5 left-1.5 rounded-full bg-ink/75 px-2 py-0.5 text-[11px]/4 text-on-ink">
          AI-afbeelding
        </span>
      )}
    </span>
  );
}
