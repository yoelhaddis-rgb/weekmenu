import Image from "next/image";
import { recipeImageUrl } from "@/lib/recipe-images";

/**
 * De AI-foto van een recept met het label "AI-afbeelding" eronder. Alle plekken die een receptfoto tonen gebruiken dit,
 * zodat het label overal meekomt. Zonder foto tonen we een neutraal vlak en geen label.
 */
export function RecipePhoto({ id, name, size }: { id: string; name: string; size: "thumb" | "large" }) {
  const src = recipeImageUrl(id);
  const large = size === "large";
  return (
    <span className={large ? "block w-full max-w-[420px]" : "block w-[72px] shrink-0"}>
      <span className={`block overflow-hidden bg-current/10 ${large ? "aspect-square rounded-2xl" : "size-[72px] rounded-lg"}`}>
        {src && (
          <Image
            src={src}
            alt={`${name} (AI-afbeelding)`}
            width={large ? 640 : 72}
            height={large ? 640 : 72}
            priority={large}
            className={large ? "size-full object-cover" : "size-[72px] object-cover"}
          />
        )}
      </span>
      {src && (
        <span className={`mt-0.5 block opacity-70 ${large ? "text-xs/4" : "text-center text-[10px]/3"}`}>AI-afbeelding</span>
      )}
    </span>
  );
}
