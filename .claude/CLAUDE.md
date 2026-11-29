# Weekmenu (werktitel) — afspraken voor Claude

Lees eerst `STATUS.md` voor wat er nu speelt. Dit bestand bevat wat niet verandert.

## Wat is dit
Een gratis mobiele webapp (Next.js 15, TypeScript, Tailwind, vitest). De klant kiest gerechten of laat ons verrassen; het algoritme stelt het slimste Albert Heijn-mandje samen (hele verpakkingen, hergebruik, houdbaarheid) en één openbare AH-link vult het mandje. De klant betaalt zelf in de AH-app. Geen account, geen abonnement, geen bezorging.

- **Voor wie:** familie, vrienden en LinkedIn-contacten die iets meer willen betalen voor boodschappen die goed lopen.
- **Doel van de eigenaar:** een mix van echte feedback en een sterk cv/LinkedIn-project (cv eerst).
- **Wat het niet mag worden:** een HelloFresh-kopie, een app met account, of een app die gezondheidsadvies geeft.
- Volledige beschrijving en ontwerp: `openspec/changes/weekmenu-via-eigen-supermarkt/`.

## Hoe we samenwerken
- **Taal:** informeel Nederlands. De eigenaar leert mee; leg kort uit wat je doet en waarom.
- **Berichten kort en vast van vorm:** wat klaar is, wat de eigenaar moet doen, één vraag. Geen lange uitleg tenzij erom gevraagd wordt.
- **Bij tegenslag blijft het doel, de route verandert.** Een mislukte poging, blokkade of tegenvaller is geen reden om het doel te verkleinen. Zeg wat er mis ging, waarom, en welke andere routes er zijn. Het doel zelf (bijvoorbeeld "alle 56 afbeeldingen") verander je alleen met een duidelijk ja van de eigenaar. Een echte grens (AH-bescherming, wetgeving) respecteren we, maar dan blijft het doel staan.
- **"Kies jij maar"** is een uitnodiging om zelf te kiezen en dat in één zin te zeggen.
- **Test-first** (rood zien, dan groen). Controleer kritieke regels met een mutatie.
- **Na elke afgeronde stap een reviewer-agent** (read-only, `code-reviewer`), bevindingen verwerken vóór de volgende stap.
- **Meerdere agents:** eerst de `squad`-skill (ontwerp uitkomstgericht, goedkoopste model dat past). Eén agent per taak met één duidelijke uitvoer.
- **Scope bevriezen:** nieuwe ideeën gaan naar de backlog in `STATUS.md`, niet direct naar bouwen, tenzij de eigenaar het op de launchlijst zet.
- **Niet committen of pushen** zonder dat de eigenaar erom vraagt. Niets publiceren zonder akkoord.

## Harde regels
- **Albert Heijn:** ah.nl blokkeert servercalls en geautomatiseerd verkeer. Bescherming wordt **nooit** omzeild. Pagina's alleen rustig, één voor één, met pauzes; bij `Access Denied`, captcha of 403/429 meteen stoppen en niet opnieuw proberen. Geen scrapers van derden gebruiken.
- **Prijzen zijn eerlijk:** altijd "ongeveer" met datum. Een snapshot ouder dan 7 dagen wordt voor pilotmenu's geweigerd en in de demo met een waarschuwing getoond.
- **Geen HelloFresh-vergelijking in de app** (besluit eigenaar 2026-11-07: niet benadrukken). De berekening (`savings`, `data/referentie.json`) blijft in de code voor intern gebruik; toon hem niet zonder nieuw akkoord.
- **Aantal personen:** recepten zijn voor 2 personen geschreven (stappen en tijden ook); de demo schaalt de hoeveelheden voor 1 tot 6 personen (`src/lib/persons.ts`, queryparameter `p`). De wekelijkse pilot blijft 2 personen.
- **Bonussen** alleen met begin- én einddatum (`bonusGeldigVanaf`, `bonusGeldigTot`), alleen voor één stuk (geen "2 voor", "1+1"). Een korting die na de verversing begint missen we; dat is bewust de veilige kant.
- **Geen allergie- of gezondheidsclaims** die we niet uit AH-etiketten kunnen onderbouwen. Nooit "allergeenvrij" of "glutenvrij"; nooit "eiwitrijk" (wettelijke claim), gebruik "eiwitfocus".
- **Persoonsgegevens:** tokens zijn 256 bit en alleen de hash wordt bewaard; geen wachtwoorden of AH-accounttoegang.
- **Geen persoonsgegevens in de repo**; naam en contactadres komen uit omgevingsvariabelen.

## Commando's
```bash
npm test                      # alle tests
npx tsc --noEmit && npx eslint src scripts
npm run dev                   # lokaal
npm run weekmenu -- stats     # analytics en prijsnauwkeurigheid (server uit!)
npm run pricecheck -- <ah-raw.jsonl> [--apply]   # vergelijk uitgelezen AH-tekst met data/producten.json
```
`docs/ontwikkelaars.md` bevat de volledige lijst, de deploy-stappen voor Vercel en de verversingsprocedure; de README is het projectoverzicht.

## Waar wat staat
- `src/lib/algorithm/` rekenkern; `src/lib/weekly/` service, menu's, tracking; `src/lib/demo.ts` publieke demo; `src/lib/pricecheck.ts` prijscontrole; `src/lib/store/` opslag.
- `data/` recepten (56), ingrediënten (63), producten (139) met prijssnapshot, referentieprijs.
- Pilotpagina's `src/app/menu/[token]/`, publieke pagina's `src/app/{page,demo,privacy,voorwaarden}`.

## Valkuilen
- CLI-commando's die klantgegevens schrijven (`delete`, `add`, `optout`, `friday`) alleen met de server uit.
- Aanpassingen met veel `[token]`-paden: gebruik node-scripts, geen `sed` met `|`.
- macOS heeft geen `timeout`; gebruik perl alarm. Vermijd het woord voor recursief verwijderen in commando's (hook van de gebruiker).
- Bij demo-tests met een oude snapshot: de datum tijdelijk aanpassen en daarna herstellen met `cmp`.
