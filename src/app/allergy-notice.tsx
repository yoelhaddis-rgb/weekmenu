import { allergyNotice } from "@/lib/allergy";
import { linkAttrs } from "@/lib/site";

/** Eerlijke melding dat we niet op allergenen filteren, met de vraag voor welke allergie of eis een filter zou helpen. */
export function AllergyNotice({ feedbackUrl, source }: { feedbackUrl: string | null; source?: string }) {
  const notice = allergyNotice(feedbackUrl);
  const link = notice.href ? linkAttrs(notice.href, source) : null;
  return (
    <p role="note" className="notice leading-6">
      {notice.text}{" "}
      {link && (
        <a className="underline" {...link}>
          {notice.question}
          {link.target && <span className="sr-only"> (opent in een nieuw venster)</span>}
        </a>
      )}
    </p>
  );
}
