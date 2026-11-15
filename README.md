# Weekmenu via je eigen supermarkt (werktitel)

Elke vrijdag een menu van 3 recepten voor 2 personen, zo gekozen dat hele Albert Heijn-verpakkingen opgaan, met één link die het AH-mandje vult. De volledige beschrijving, het ontwerp en de taken staan in `openspec/changes/weekmenu-via-eigen-supermarkt/`.

## Wat is dit?
Een weekmenu-planner voor mensen die bij Albert Heijn boodschappen doen. Het algoritme kiest uit een pool van 56 recepten (7 keukens) de combinatie van 3 recepten voor 2 personen waarvan het AH-mandje het goedkoopst is, rekening houdend met verpakkingsgroottes, houdbaarheid, wat je nog in huis hebt en de bonus. Eén openbare AH-link (`/mijnlijst/add-multiple`) vult het mandje; de klant betaalt zelf in de AH-app, er is geen inlog nodig.

- **Algoritme** (`src/lib/algorithm/`): hele verpakkingen kiezen, voorraadmodel per houdbaarheidsklasse, weekkeuze over alle combinaties met een zachte variatiestraf, hoogstens 2 keukens per week. De berekening duurt ongeveer 0,25 seconde.
- **Tests**: 400+ tests met vitest, geschreven test-first; kritieke regels zijn met mutaties gecontroleerd.
- **Meting en onderbouwing**: `openspec/changes/weekmenu-via-eigen-supermarkt/besparing-meting.md`.
- **Veiligheid**: tokenlinks van 256 bit waarvan alleen de hash wordt bewaard, rate limiting, beveiligingsheaders, geen wachtwoorden of accounttoegang.

## Demo online zetten (Vercel)
De publieke demo (`/` en `/demo`) heeft geen database nodig: de data staat in de build. De pilotpagina's (`/menu/<token>`) hebben opslag nodig en werken zonder klanten gewoon als "link niet geldig".

1. Zet het project op GitHub en importeer het in Vercel (framework Next.js wordt herkend).
2. Zet deze omgevingsvariabelen (Project Settings > Environment Variables), en deploy daarna opnieuw:
   - `WEEKMENU_OWNER_NAME`: je naam, voor de privacyverklaring.
   - `WEEKMENU_CONTACT_EMAIL`: contactadres voor de privacyverklaring en de voorwaarden.
   - `WEEKMENU_FEEDBACK_URL`: link naar een feedbackformulier (bijvoorbeeld Tally of Google Forms, https). Dit is de knop "Geef je reactie" en "Doe mee aan de pilot".
   - `BLOB_READ_WRITE_TOKEN`: privé Vercel Blob-store (regio Frankfurt) voor de eigen feedbackpagina `/feedback`. Zonder `WEEKMENU_FEEDBACK_URL` linken de knoppen "Geef je reactie" dan naar `/feedback`.
   - `WEEKMENU_SITE_URL`: optioneel, je eigen domein; zonder dit gebruikt de site het Vercel-adres voor de voorbeeldkaart bij het delen van een link.
3. Controleer `/`, `/demo`, `/privacy` en deel de link op LinkedIn.
4. De site staat op `noindex` (Google toont hem niet); delen via LinkedIn werkt gewoon, met de voorbeeldkaart uit `opengraph-image.tsx`.
5. De demo gebruikt de prijzen van de snapshot-datum in `data/producten.json` en zet die datum erbij. Zijn ze ouder dan 7 dagen, dan toont de pagina automatisch een waarschuwing met het aantal dagen (de pilotmenu's weigeren zulke prijzen helemaal). Vernieuw ze handmatig (zie hieronder) als je ze actueler wilt tonen.

## Commando's
```bash
npm test              # alle tests (vitest)
npm run dev           # Next.js ontwikkelserver
npm run weekmenu -- add --naam "Sanne" --telefoon +31612345678 --optin   # pilotklant toevoegen
npm run weekmenu -- list                  # klanten tonen
WEEKMENU_BASE_URL=https://... npm run weekmenu -- friday [--replace] [--klant <id>]   # menu's maken en berichten printen
npm run weekmenu -- optout --klant <id>   # WhatsApp-toestemming uitzetten
npx tsc --noEmit      # typecontrole
npx eslint src        # lint
```

## Feedback lezen en verwijderen
Antwoorden van `/feedback` staan als losse JSON-bestanden (`feedback/<datum>-<random>.json`) in de privé Blob-store. De CLI leest de token uit `.env.local` (of uit de omgeving):
```bash
npm run feedback                          # alle antwoorden, nieuwste eerst
npm run feedback -- delete <pad>          # één antwoord verwijderen, bijvoorbeeld feedback/2026-11-14T10-20-30-456Z-abc123.json
npm run feedback -- purge --older-than 365        # droge run: toont wat ouder is dan 365 dagen
npm run feedback -- purge --older-than 365 --yes  # verwijdert dat echt (alleen onder feedback/)
```
Er wordt geen IP-adres of apparaatinfo bewaard. Wie om verwijdering vraagt, zoek je op tijdstip of contactgegeven. Bewaartermijn: uiterlijk 12 maanden.

## Indeling
- `data/recepten.json`, `data/ingredienten.json`: de receptenpool en de generieke ingrediënten (type, houdbaarheid, eenheid).
- `data/producten.json`: kandidaat-AH-producten per ingrediënt (de prijssnapshot).
- `src/lib/algorithm/`: het algoritme (verpakkingen kiezen, mandje, voorraadmodel, weekkeuze, review).
- `src/lib/ah.ts`: de `add-multiple`-link voor het AH-mandje. `src/lib/savings.ts`: besparingsberekening. `src/lib/snapshot.ts`: bewaking van de prijsdata. `src/lib/data.ts`: laden van de data.

## Draaien
- `WEEKMENU_BASE_URL`: de publieke URL waarmee de links in de berichten beginnen. Verplicht voor `friday` (geen standaardwaarde, zodat er geen berichten met localhost-links ontstaan).
- `WEEKMENU_DATA_DIR`: waar klantgegevens als JSON worden bewaard (standaard `data/runtime/`, staat in .gitignore). Eén serverproces tegelijk; voor meer is de Supabase-opslag nodig.
- Rate limiting en vergrendeling zitten in het geheugen van het proces. De limiet gebruikt `x-forwarded-for`: zet die alleen achter een proxy die de header zelf overschrijft (anders kan een bezoeker zijn adres verzinnen), en zet HSTS op die proxy. Zonder bekend adres gelden alleen de algemene limieten.
- Draai `add`, `delete`, `optout` en `friday` terwijl de server uit staat (of in hetzelfde proces): de vergrendeling van klantgegevens werkt alleen binnen één proces, en een gelijktijdig schrijven vanuit de server kan een verwijderde klant terugzetten.
- Het gebeurtenissenlogboek (`stats`) telt ook openen door linkvoorbeelden (WhatsApp, virusscanners): "pagina geopend" kan te hoog uitvallen.
- De tokenlink verschijnt alleen in de uitvoer van `friday` (we bewaren alleen de hash): bewaar of verstuur het bericht meteen.

## Wekelijks de AH-prijzen verversen
AH-prijzen en bonussen wisselen wekelijks, en een snapshot ouder dan 7 dagen wordt geweigerd (`assertSnapshotFresh`). ah.nl weigert gewone servercalls (bot-bescherming); die bescherming wordt niet omzeild, dus dit gebeurt handmatig via de browser.

1. Zoek per ingrediënt in `data/producten.json` het product op ah.nl en controleer AH-id (het nummer na `wi` in de product-URL), prijs en verpakkingsgrootte.
2. Zet de maat om naar de eenheid van het ingrediënt (zie `_meta.aannames`, bijvoorbeeld 1 bol knoflook = 10 tenen).
3. Een bonus nemen we alleen op als hij voor **één stuk** de prijs verlaagt (dus niet "2 voor", "1+1 gratis" of "vanaf 2 stuks"), en alleen met begin- en einddatum: `bonusPrice`, `bonusGeldigVanaf` en `bonusGeldigTot` (ISO-datums). Een bonus die nog niet is begonnen, of al is afgelopen, telt niet mee; dan geldt de normale `price`. Zonder een van beide datums telt de bonus ook niet. Een korting die ná de verversing begint, missen we tot de volgende verversing: de getoonde prijs is dan iets te hoog. Dat is bewust de veilige kant, en het AH-mandje zelf toont altijd de echte prijs.
4. Zet bij elk product dat je hebt uitgelezen `gezien` op de datum van de uitlezing (ISO). Er is geen datum meer voor het hele bestand (`_meta.datum` is vervallen): prijzen mogen in delen worden ververst, bijvoorbeeld eerst de ~33 meest gebruikte producten. Een mandje of menu krijgt als prijsdatum de **oudste** `gezien` van de producten die erin zitten, en de 7-dagenregel (pilot: weigeren, demo: waarschuwing) geldt op die datum per mandje.
   Met `npm run pricecheck -- <ah-raw.jsonl> --apply` gaat het vanzelf: elk product dat in de invoer stond en klopt krijgt `gezien` = vandaag (ook als de prijs gelijk bleef); producten die niet in de invoer stonden, of waar een mens moet kijken (andere naam, grote sprong, onzekere actie, onleesbare pagina), houden hun oude datum.
   `npm run pricecheck -- --stats` toont per product de leeftijd in dagen en welk aandeel van de hoofdproducten (eerste product per ingrediënt, gewogen naar gebruik in de recepten) jonger is dan 7 dagen.
5. Draai `npm test`; de tests controleren onder meer de datastructuur, unieke id's en dat elk recept een mandje krijgt.
