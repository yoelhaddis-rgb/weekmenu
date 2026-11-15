"use server";

import { randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { submitFeedback } from "@/lib/feedback";
import { blobFeedbackStore } from "@/lib/feedback-store";
import { clientKeyFrom } from "@/lib/web/client";
import { getFeedbackLimits } from "@/lib/web/guard";

const FIELDS = ["keuze", "wekelijks", "mist", "allergie", "contact", "bron", "hp_x"] as const;

export async function sendFeedback(formData: FormData) {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  if (!token) redirect("/feedback?fout=niet-beschikbaar");

  const key = clientKeyFrom(await headers());

  const raw: Record<string, string> = {};
  for (const name of FIELDS) {
    const value = formData.get(name);
    if (typeof value === "string") raw[name] = value;
  }

  const result = await submitFeedback(raw, {
    store: blobFeedbackStore(token),
    now: () => new Date(),
    random: () => randomBytes(6).toString("hex"),
    // Pas na validatie: lege of ongeldige formulieren kosten geen ruimte in de limiet.
    admit: () => getFeedbackLimits().admit(key),
  });

  // Een bot (honeypot) krijgt hetzelfde "bedankt" te zien, zodat hij niet weet dat hij is herkend.
  if (result.status === "ok" || result.status === "genegeerd") redirect("/feedback?verzonden=1");
  redirect(`/feedback?fout=${result.status}`);
}
