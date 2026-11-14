import { allergyNotice } from "@/lib/allergy";

/** Eerlijke melding dat we niet op allergenen filteren, met de vraag welke allergie de bezoeker heeft. */
export function AllergyNotice({ feedbackUrl }: { feedbackUrl: string | null }) {
  const notice = allergyNotice(feedbackUrl);
  return (
    <p role="note" className="text-sm/6 text-soft">
      {notice.text}{" "}
      {notice.href && (
        <a className="underline" href={notice.href} rel="noopener noreferrer" target="_blank">
          {notice.question}
          <span className="sr-only"> (opent in een nieuw venster)</span>
        </a>
      )}
    </p>
  );
}
