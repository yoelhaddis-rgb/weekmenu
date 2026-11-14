import { deleteFeedback, listFeedback } from "../src/lib/feedback-store";

const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();
if (!token) {
  console.error("BLOB_READ_WRITE_TOKEN ontbreekt. Draai via `npm run feedback` (leest .env.local).");
  process.exit(1);
}

const [command, target] = process.argv.slice(2);

async function main(token: string) {
  if (command === "delete") {
    if (!target) throw new Error("Gebruik: npm run feedback -- delete <pad>   (bijvoorbeeld feedback/2026-...json)");
    await deleteFeedback(token, target);
    console.log(`Verwijderd: ${target}`);
    return;
  }
  if (command !== undefined) throw new Error("Onbekend commando. Gebruik: npm run feedback  of  npm run feedback -- delete <pad>");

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
