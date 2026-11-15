import { deleteFeedback, listFeedback, purgeFeedback } from "../src/lib/feedback-store";

const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();
if (!token) {
  console.error("BLOB_READ_WRITE_TOKEN ontbreekt. Draai via `npm run feedback` (leest .env.local).");
  process.exit(1);
}

const [command, target, ...rest] = process.argv.slice(2);

async function main(token: string) {
  if (command === "delete") {
    if (!target) throw new Error("Gebruik: npm run feedback -- delete <pad>   (bijvoorbeeld feedback/2026-...json)");
    await deleteFeedback(token, target);
    console.log(`Verwijderd: ${target}`);
    return;
  }
  if (command === "purge") {
    const flags = [target, ...rest];
    const at = flags.indexOf("--older-than");
    const days = Number(flags[at + 1]);
    if (at < 0 || !Number.isInteger(days) || days < 0) throw new Error("Gebruik: npm run feedback -- purge --older-than <dagen> [--yes]");
    const apply = flags.includes("--yes");
    const removed = await purgeFeedback(token, days, apply);
    for (const pathname of removed) console.log(pathname);
    console.log(apply ? `${removed.length} verwijderd.` : `Droge run: ${removed.length} zouden verwijderd worden. Voeg --yes toe om echt te verwijderen.`);
    return;
  }
  if (command !== undefined) throw new Error("Onbekend commando. Gebruik: npm run feedback  , npm run feedback -- delete <pad>  of  npm run feedback -- purge --older-than <dagen> [--yes]");

  const items = await listFeedback(token);
  if (items.length === 0) console.log("Nog geen feedback.");
  for (const item of items) {
    console.log(`--- ${item.pathname}`);
    console.log(JSON.stringify(item.content, null, 2));
  }
  if (items.length > 0) console.log(`\n${items.length} antwoord(en), nieuwste eerst.`);
}

main(token).catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
