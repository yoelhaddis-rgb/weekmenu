/**
 * Beheer van de pilot vanaf de terminal.
 *
 *   npm run weekmenu -- add --naam "Sanne de Vries" --telefoon +31612345678 --optin
 *   npm run weekmenu -- list
 *   npm run weekmenu -- optout --klant <id>
 *   npm run weekmenu -- delete --klant <id>
 *   npm run weekmenu -- stats
 *   WEEKMENU_BASE_URL=https://jouw-domein.nl npm run weekmenu -- friday [--replace] [--klant <id>]
 */
import { parseArgs } from "node:util";
import { loadContext } from "../src/lib/context";
import { getStore } from "../src/lib/store/instance";
import { runFridayJob } from "../src/lib/weekly/friday";
import { buildReport } from "../src/lib/analytics";
import { recipeCountOf } from "../src/lib/weekly/recipeCount";
import { createCustomer, deleteCustomerData, optOut, whatsAppBlocker } from "../src/lib/weekly/service";

const USAGE = `Gebruik:
  add --naam <naam> [--telefoon +31612345678] [--optin]   voeg een pilotklant toe
      [--recepten <2-6>]                                   aantal recepten per menu (standaard 3)
  list                                                     toon alle klanten
  optout --klant <id>                                      zet WhatsApp-toestemming uit
  delete --klant <id>                                      verwijder een klant met al zijn gegevens
  stats                                                    toon waar klanten afhaken en de betaalpeiling
  friday [--replace] [--klant <id>]                        maak menu's en print de WhatsApp-berichten
                                                           (vereist WEEKMENU_BASE_URL)`;

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      naam: { type: "string" },
      telefoon: { type: "string" },
      optin: { type: "boolean", default: false },
      replace: { type: "boolean", default: false },
      klant: { type: "string" },
      recepten: { type: "string" },
    },
  });
  const store = getStore();
  const [command] = positionals;

  if (command === "add") {
    if (!values.naam) throw new Error("--naam is verplicht");
    const customer = await createCustomer(store, {
      naam: values.naam,
      telefoon: values.telefoon,
      whatsappOptIn: values.optin,
      ...(values.recepten !== undefined && { aantalRecepten: Number(values.recepten) }),
    });
    console.log(`Klant toegevoegd: ${customer.naam} (${customer.id})`);
  } else if (command === "list") {
    const customers = await store.listCustomers();
    if (customers.length === 0) console.log("Nog geen klanten.");
    for (const c of customers) {
      console.log(`${c.naam}\t${c.telefoon ?? "-"}\t${recipeCountOf(c)} recepten\t${whatsAppBlocker(c) ?? "mag berichten"}\t${c.id}`);
    }
  } else if (command === "delete") {
    if (!values.klant) throw new Error("--klant <id> is verplicht");
    const deleted = await deleteCustomerData(store, values.klant);
    console.log(deleted ? "Klant en alle bijbehorende gegevens zijn verwijderd." : "Klant niet gevonden.");
    if (!deleted) process.exitCode = 1;
  } else if (command === "stats") {
    const report = buildReport(await store.listEvents());
    console.log(`Menu's gemaakt: ${report.menus}`);
    for (const [step, count] of Object.entries(report.steps)) {
      const share = report.menus > 0 ? ` (${Math.round((count / report.menus) * 100)}%)` : "";
      console.log(`  ${step.padEnd(20)} ${count}${share}`);
    }
    console.log("Betaalpeiling (laatste antwoord per klant):", report.willingness);
    const accuracy = report.priceAccuracy;
    console.log("Klopte het bedrag in AH (laatste antwoord per menu):", accuracy.answers);
    if (accuracy.avgAbsDeviationPct !== null) {
      console.log(
        `Afwijking bij ${accuracy.withAmount} ingevulde bedragen: gemiddeld ${accuracy.avgDeviationPct!.toFixed(1)}% (AH duurder = plus), gemiddeld absoluut ${accuracy.avgAbsDeviationPct.toFixed(1)}%`,
      );
    }
  } else if (command === "optout") {
    if (!values.klant) throw new Error("--klant <id> is verplicht");
    await optOut(store, values.klant);
    console.log("Toestemming uitgezet: deze klant krijgt geen berichten meer.");
  } else if (command === "friday") {
    const baseUrl = process.env.WEEKMENU_BASE_URL;
    if (!baseUrl) {
      throw new Error("zet WEEKMENU_BASE_URL (bijvoorbeeld https://jouw-domein.nl); links met een verkeerd adres zijn onbruikbaar");
    }
    // Elk resultaat meteen printen: de link bestaat alleen hier, dus bij een crash halverwege mag niets kwijtraken.
    const entries = await runFridayJob(store, loadContext(), baseUrl, {
      replace: values.replace,
      customerId: values.klant,
      onEntry: (entry) => {
        console.log(`\n=== ${entry.naam}: ${entry.status}${entry.reden ? ` (${entry.reden})` : ""}`);
        if (entry.message) console.log(`Naar: ${entry.telefoon}\n\n${entry.message}`);
        for (const warning of entry.warnings) console.log(`LET OP: ${warning}`);
      },
    });
    if (entries.some((e) => e.status === "bericht")) {
      console.log("\nBewaar of verstuur deze berichten nu: de links staan nergens anders (kwijt? draai opnieuw met --replace).");
    }
    if (entries.some((e) => e.status === "fout")) process.exitCode = 1;
  } else {
    console.log(USAGE);
    process.exitCode = command ? 1 : 0;
  }
}

main().catch((error) => {
  console.error(`Fout: ${error.message}`);
  process.exit(1);
});
