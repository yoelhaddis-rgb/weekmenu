import { del, get, list, put } from "@vercel/blob";
import type { FeedbackStore } from "./feedback";

const PREFIX = "feedback/";

/** Privé Vercel Blob-store: een bestand per antwoord, nooit publiek leesbaar. */
export function blobFeedbackStore(token: string): FeedbackStore {
  return {
    async save(pathname, body) {
      await put(pathname, body, {
        access: "private",
        token,
        contentType: "application/json",
        addRandomSuffix: false,
        allowOverwrite: false,
      });
    },
  };
}

export interface StoredFeedback {
  pathname: string;
  uploadedAt: Date;
  /** Geparste inhoud, of de ruwe tekst als die geen geldige JSON bleek. */
  content: unknown;
}

/** Alle antwoorden, nieuwste eerst (voor de CLI). */
export async function listFeedback(token: string): Promise<StoredFeedback[]> {
  const blobs: { pathname: string; uploadedAt: Date }[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix: PREFIX, token, cursor });
    blobs.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);

  const items = await Promise.all(
    blobs.map(async ({ pathname, uploadedAt }): Promise<StoredFeedback> => {
      const result = await get(pathname, { access: "private", token, useCache: false });
      const raw = result && result.statusCode === 200 ? await new Response(result.stream).text() : "";
      let content: unknown = raw;
      try {
        content = JSON.parse(raw);
      } catch {
        /* ruwe tekst tonen */
      }
      return { pathname, uploadedAt, content };
    }),
  );
  return items.sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime());
}

/** Verwijdert één antwoord; weigert paden buiten `feedback/`. */
export async function deleteFeedback(token: string, pathname: string): Promise<void> {
  if (!pathname.startsWith(PREFIX) || pathname.includes("..")) throw new Error(`Alleen paden onder ${PREFIX} zijn toegestaan.`);
  await del(pathname, { token });
}
