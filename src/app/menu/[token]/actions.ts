"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { loadContext } from "@/lib/context";
import { getStore } from "@/lib/store/instance";
import {
  chooseOption,
  completeOnboarding,
  confirmMenu,
  saveReview as saveReviewChoices,
  type ActionResult,
} from "@/lib/weekly/service";
import { setCuisinePreference } from "@/lib/weekly/cuisines";
import { swapRecipe } from "@/lib/weekly/swap";
import { answerWillingness, answerPriceAccuracy } from "@/lib/weekly/tracking";
import { clientKeyFrom } from "@/lib/web/client";
import { preferenceFrom } from "@/lib/web/preference";
import { getGuard } from "@/lib/web/guard";
import { codeForReason } from "@/lib/web/messages";

const MAX_TOKEN_LENGTH = 200;
const TOKEN_DEAD = new Set(["ongeldig", "verlopen", "vervangen"]);

function back(token: string, code: string): never {
  redirect(`/menu/${encodeURIComponent(token)}?m=${code}`);
}

/** Leest het token uit het formulier en past de limieten toe; bij een probleem gaat de klant terug met een melding. */
async function begin(formData: FormData): Promise<{ token: string; key: string }> {
  const token = String(formData.get("token") ?? "").slice(0, MAX_TOKEN_LENGTH);
  const key = clientKeyFrom(await headers());
  if (!getGuard().admit(key).allowed) back(token, "fout");
  return { token, key };
}

function finish(token: string, key: string, result: ActionResult, success: string): never {
  if (result.ok) back(token, result.repriced ? "herprijsd" : success);
  if (TOKEN_DEAD.has(result.reason)) getGuard().recordFailure(key);
  back(token, codeForReason(result.reason));
}

const ids = (formData: FormData, name: string) => formData.getAll(name).map(String);

export async function choose(formData: FormData) {
  const { token, key } = await begin(formData);
  const result = await chooseOption(getStore(), token, Number(formData.get("option")), loadContext().today);
  finish(token, key, result, "opgeslagen");
}

export async function saveOnboarding(formData: FormData) {
  const { token, key } = await begin(formData);
  const result = await completeOnboarding(getStore(), token, ids(formData, "have"), loadContext());
  finish(token, key, result, "opgeslagen");
}

export async function saveReview(formData: FormData) {
  const { token, key } = await begin(formData);
  const result = await saveReviewChoices(
    getStore(),
    token,
    { notInStock: ids(formData, "notInStock"), rejected: ids(formData, "rejected") },
    loadContext(),
  );
  finish(token, key, result, "opgeslagen");
}

export async function chooseCuisines(formData: FormData) {
  const { token, key } = await begin(formData);
  const result = await setCuisinePreference(getStore(), token, preferenceFrom(formData), loadContext());
  // Een keuze zonder leverbaar mandje: het huidige menu blijft staan, dus geen "nieuw menu"-melding.
  if (!result.ok && result.reason === "producten niet meer beschikbaar") back(token, "keuze-onmogelijk");
  finish(token, key, result, "keuken");
}

export async function swap(formData: FormData) {
  const { token, key } = await begin(formData);
  const result = await swapRecipe(
    getStore(),
    token,
    { replaceId: String(formData.get("replaceId") ?? ""), withId: String(formData.get("withId") ?? "") },
    loadContext(),
  );
  // Een recept zonder leverbaar product: dat is een mislukte wissel, geen reden voor een heel nieuw menu.
  if (!result.ok && result.reason === "producten niet meer beschikbaar") back(token, "wissel");
  finish(token, key, result, "gewisseld");
}

export async function answerPoll(formData: FormData) {
  const { token, key } = await begin(formData);
  const result = await answerWillingness(getStore(), token, String(formData.get("answer") ?? ""), loadContext().today);
  if (result.ok) back(token, "bedankt");
  if (TOKEN_DEAD.has(result.reason)) getGuard().recordFailure(key);
  back(token, codeForReason(result.reason));
}

export async function answerPrice(formData: FormData) {
  const { token, key } = await begin(formData);
  const result = await answerPriceAccuracy(
    getStore(),
    token,
    String(formData.get("answer") ?? ""),
    String(formData.get("amount") ?? ""),
    loadContext().today,
  );
  if (result.ok) back(token, "prijs-bedankt");
  if (TOKEN_DEAD.has(result.reason)) getGuard().recordFailure(key);
  back(token, codeForReason(result.reason));
}

/** De klant gaat naar AH: het menu wordt bevestigd en daarna sturen we door naar de link die het mandje vult. */
export async function confirm(formData: FormData) {
  const { token, key } = await begin(formData);
  const result = await confirmMenu(getStore(), token, loadContext());
  if (!result.ok) finish(token, key, result, "opgeslagen");
  // De prijzen waren verouderd: het menu is opnieuw geprijsd maar nog niet bevestigd. Eerst de nieuwe prijzen laten zien.
  if (result.menu.confirmedAt === undefined) back(token, "herprijsd");
  const url = result.menu.options[result.menu.chosen].url;
  if (url === null) back(token, "klaar");
  if (!url.startsWith("https://www.ah.nl/")) back(token, "fout");
  redirect(url);
}
