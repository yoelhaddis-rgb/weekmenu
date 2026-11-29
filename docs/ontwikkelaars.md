# Voor ontwikkelaars

Praktische handleiding: draaien, online zetten, prijzen en bonussen verversen. Het overzicht van het project staat in de [README](../README.md).

De volledige beschrijving, het ontwerp en de taken staan in `docs/internal/openspec/changes/weekmenu-via-eigen-supermarkt/`.

## Wat is dit?
Een weekmenu-planner voor mensen die bij Albert Heijn boodschappen doen. Het algoritme kiest uit een pool van 56 recepten (7 keukens) de combinatie van 3 recepten voor 2 personen waarvan het AH-mandje het goedkoopst is, rekening houdend met verpakkingsgroottes, houdbaarheid, wat je nog in huis hebt en de bonus. Eén openbare AH-link (`/mijnlijst/add-multiple`) vult het mandje; de klant betaalt zelf in de AH-app, er is geen inlog nodig.

- **Algoritme** (`src/lib/algorithm/`): hele verpakkingen kiezen, voorraadmodel per houdbaarheidsklasse, weekkeuze over alle combinaties met een zachte variatiestraf, hoogstens 2 keukens per week. De berekening duurt ongeveer 0,25 seconde.
- **Tests**: 1400+ tests met vitest, geschreven test-first; kritieke regels zijn met mutaties gecontroleerd.
- **Meting en onderbouwing**: `docs/internal/openspec/changes/weekmenu-via-eigen-supermarkt/besparing-meting.md`.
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
3. Een merge naar `main` zet de productiesite niet live (`vercel.json`). Live zetten gaat met `vercel deploy --prod` vanaf een schone checkout van `main`, alleen na akkoord van de eigenaar (`docs/sdlc.md`).
4. Controleer `/`, `/demo`, `/privacy` en deel de link op LinkedIn.
5. De site staat op `noindex` (Google toont hem niet); delen via LinkedIn werkt gewoon, met de voorbeeldkaart uit `opengraph-image.tsx`.
6. Elk product in `data/producten.json` heeft een eigen controledatum (`gezien`); een mandje toont de oudste datum van de producten erin. Zijn ze ouder dan 7 dagen, dan toont de pagina automatisch een waarschuwing met het aantal dagen (de pilotmenu's weigeren zulke prijzen helemaal). Vernieuw ze handmatig (zie hieronder) als je ze actueler wilt tonen.

## Commando's
```bash
npm test              # alle tests (vitest)
npm run dev           # Next.js ontwikkelserver
npm run weekmenu -- add --naam "<naam>" --telefoon <+316...> --optin   # pilotklant toevoegen
npm run weekmenu -- list                  # klanten tonen
WEEKMENU_BASE_URL=https://... npm run weekmenu -- friday [--replace] [--klant <id>]   # menu's maken en berichten printen
npm run weekmenu -- optout --klant <id>   # WhatsApp-toestemming uitzetten
npx tsc --noEmit      # typecontrole
npx eslint src        # lint
```

## Feedback lezen en verwijderen
Antwoorden van `/feedback` staan als losse JSON-bestanden (`feedback/<datum>-<random>.json`) in de privé Blob-store. De CLI leest de token uit `.env.local`; dat bestand moet bestaan (`npm run feedback` gebruikt `--env-file`):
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

## Checkjebon als signaal (welke producten eerst controleren)
De gepubliceerde export van [Checkjebon](https://github.com/supermarkt/checkjebon) (`data/supermarkets.json`) helpt bepalen welke AH-producten je eerst opnieuw uitleest. Download het bestand zelf. Er wordt niets gescraped.

`npm run checkjebon -- supermarkets.json` koppelt de export op AH-id aan `data/producten.json` en zet in deze volgorde:
1. exacte verpakking met prijsafwijking;
2. onzekere verpakking (ca., multipack, rekeneenheid), ontbrekend of dubbel;
3. exacte match zonder afwijking.

Het script **schrijft niets**. Een Checkjebon-prijs wordt nooit een gebruikersprijs, `gezien`-datum of bonus: de export heeft geen controledatum per product. Prijzen veranderen alleen via `npm run pricecheck` op uitgelezen AH-pagina's, met de 7-dagengrens.

## Receptadvies

`/demo/advies`: opzet, evaluatie en grenzen in [`receptadvies.md`](receptadvies.md); doelen en uitslagen in `evals/advies/DOELEN.md`. Commando's: `npm run advies:eval`, `npm run advies:holdout`, `npm run advies:hard`, `npm run advies:uitbreiden`.

## Bonus van de week
**Er wordt nooit iets automatisch geschreven.** Alleen de product-id's die je zelf met `--accept` noemt, komen in `data/producten.json`; "zeker" is een aanbeveling, geen schrijfopdracht.

Eens per week alle bonussen in één keer, zonder per product te zoeken (vrijdag na ±13:00, als de nieuwe week op ah.nl/bonus staat):

1. Open ah.nl/bonus, kopieer de hele paginatekst (alles selecteren) en plak die in een tekstbestand, bijvoorbeeld `bonus.txt` (buiten de repo).
2. `npm run bonus -- bonus.txt` toont de controletabel en schrijft niets: **zeker** (aanbevolen: naam en inhoud komen overeen), **twijfel** (controleer extra goed) en **genegeerd** (meerstuks, bezorging en onbekende regels, nooit een bonus).
3. Controleer de tabel met de hand: klopt het product, de actie en de bonusprijs? Bonusprijzen zijn alleen voor één stuk ("voor 3.49", "25% korting", "€1 korting") en krijgen begin- en einddatum van de bonusweek. Procent en korting rekenen we op onze eigen `price`. Verder geldt:
   - **De week** komt alleen uit de ene weekkop bovenaan ("16 t/m 22 nov"; ook "30 nov. t/m 6 dec.", met jaar of met harde spaties). Staat er geen kop, een kop die geen maandag t/m zondag is, een kop onder de eerste kaart, of ergens anders in de tekst nog een datumachtige regel (elke regel met "t/m", een maandwoord zoals "20-november", "nov." of "sept", of een weekdag naast een cijfer zoals "vr. 20"; alleen de productnamen van kaarten mogen "t/m" bevatten, zoals "t/m 23 wasbeurten"), dan is **niets schrijfbaar**: alles is twijfel of genegeerd en `--apply` en `--accept` weigeren met de reden.
   - **De kop** (alles vóór de eerste kaart) moet uit bekende menu- en navigatieregels bestaan. De wisselende hero-tekst bovenaan is onbekend; dan is alles hooguit **twijfel** (controleer en gebruik `--accept`).
   - **Een kaart** ziet er in de geplakte tekst zo uit: naam / actieregel / naam nog eens / eventueel prijzen / eventueel inhoud / "0" / "0". De parser werkt met een **witte lijst** per kaart: tussen de twee namen alleen actieregels en neutrale labels; daarna hooguit twee prijzen, één inhoudsregel, de teller en neutrale regels.
   - **Neutraal** (sluit niet uit, maakt ook niets schrijfbaar): "Alleen in de winkel", "Vers uit onze oven", "uitgelicht", "Feestfavoriet", afdelingskoppen, en een advertentieblok (de regels tot en met "Advertentie"; dat blok sluit de kaart ervoor af). Staat er in, vlak boven of tussen advertentieblokken een voorwaardewoord (alleen, exclusief, premium, leden, lid, box, app, online, vanaf, bij aankoop/afname, max, gratis, voorwaarden, actie, t/m), dan is de kaart vóór de advertenties uitgesloten. "hele week" is alleen neutraal op een bezorgkaart.
   - **Uitsluitend**: elke andere regel, zoals "Kies alternatief", "Uit het assortiment", "op=op", "online", een voetnoot "*M.u.v. ...", een looptijd ("Vandaag", "hele week" op een productkaart), een staffel, een tweede actieregel, een prijs per gewicht ("100 gram 1.79") of onbekende tekst. Uitgesloten is geen twijfel: nooit geschreven, ook niet met `--accept`. Volgt er na zo'n regel geen prijs, inhoud of teller meer, of staat hij na de teller, dan sluit hij ook de volgende kaart uit. Een voetnoot onder een naam met "*" hoort alleen bij die kaart.
   - Voorwaarde- en looptijdwoorden in de productnaam ("bij aankoop van", "Premium", "per 2", "t/m", ...) sluiten als vangnet ook uit.
   - **Zeker** vraagt dezelfde naam én een inhoud die bij onze verpakking past. Zonder inhoud is een actie hooguit twijfel. Woorden tussen haakjes in de AH-naam ("(eetrijp)") horen bij de variant.
   - Naam en inhoudsregel gaan door dezelfde hoeveelheidsparser. "ca." (variabel gewicht), een bereik ("350-450 g") of een vermenigvuldiging ("2 x 500 g", "4 x 1,5 l", vergeleken op het totaal) is nooit zeker. Een vaste actieprijs ("voor 6.99") wordt nooit geschreven als óns product een variabel gewicht heeft ("AH Zalmfilet ca. 310 g").
   - **"Alle <merk> <bereik>"** ("Alle Heinz basistomatenproducten 130-520 gram") is twijfel als het merk gelijk is, de naamwoorden bij ons product passen (ook als deel van een samenstelling: basis*tomaten*producten) en onze verpakking binnen het bereik valt. Nooit zeker.
   - `--accept <id>` werkt alleen als de verpakking precies één product van ons aanwijst: dezelfde variant (woorden tussen haakjes, beide kanten), dezelfde woorden en dezelfde vaste hoeveelheid of een ca.-gewicht binnen 10%. Zonder inhoudsregel weigert `--accept` altijd (300 g, 500 g of 1 kg?). Bij "Alle <merk> <bereik>" mag `--accept` alleen bij een enkelstuks-actie ("voor X", "N% korting", "€N korting") zonder voorwaarde of voetnoot. Anders volgt een foutmelding met de reden.
4. `npm run bonus -- bonus.txt --apply --accept <id>,<id>` schrijft alleen die gecontroleerde matches (zeker of twijfel) als `bonusPrice`, `bonusGeldigVanaf` en `bonusGeldigTot` en haalt bonusvelden weg waarvan de einddatum voorbij is. Loopt een bonus van een andere periode nog (einddatum vandaag of later, ook als die op of na de nieuwe begindatum ligt), dan blijft dat product ongemoeid en meldt het script "pending": pas de nieuwe week toe na de einddatum van de lopende bonus. Zonder `--accept` schrijft `--apply` geen enkele bonus (alleen verlopen bonusvelden worden opgeruimd). Alle weigerregels van `--accept` hierboven gelden ook voor een zeker id.
5. Draai `npm test`. Bij een week die al voorbij is weigert `--apply`.
