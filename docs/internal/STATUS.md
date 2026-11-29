# STATUS — bijgewerkt 2026-11-15 (online, feedbackpagina, pescotarisch, ticket-werkwijze)

## Waar staan we
- **Online (15 nov):** https://weekmenu-sigma.vercel.app (Vercel-project `weekmenu`, privé-repo `yoelhaddis-rgb/weekmenu`). Elke merge naar `main` gaat automatisch live. Werkwijze in `docs/sdlc.md`, tickets in Orbit (project Weekmenu), modellogboek in `docs/model-log.md`.
- **Nieuw live:** eigen feedbackpagina `/feedback` (privé Vercel Blob, Frankfurt; lezen met `npm run feedback`), allergiemelding op de demopagina's, filter vegetarisch/pescotarisch (afgeleid uit `categorie` per ingrediënt), 2–6 recepten in de wekelijkse pilot.
- **Let op:** de prijssnapshot (5 okt) is ouder dan 7 dagen; de demo toont een waarschuwing tot de handmatige verversing.
- **Aantal personen (7 nov):** de demo schaalt voor 1 tot 6 personen; stappen en tijden blijven voor 2 (de pagina zegt dat). **HelloFresh-vergelijking staat niet meer in de app** (eigenaar). De wekelijkse pilot blijft 2 personen.
- **Nieuw (7 nov):** thema Keukenpapier (crème, inkt, tomaat, olijf, mosterd; serif-titels), keuzescherm `/demo/kies` met raster, chip Keuken, Vegetarisch-filter, plakkende balk met live prijs, mandje op `/demo/mandje`, receptpagina met snelkoppelingen. Beweging met GSAP (Flip, pop, schudden) en alles uit bij verminderde beweging. Contrast, focusring en 44 px-knoppen zijn met tests bewaakt. 610 tests.
- **Beveiliging:** `next` stond op een versie met een kritieke kwetsbaarheid (beeldoptimalisatie), nu 15.5.29. Rest: PostCSS in Next (alleen bouwen), vraagt Next 16.
- **Branches (lokaal, niet gepusht):** `night/2026-11-02/*`, `night/2026-11-03/*`, `night/2026-11-07/gsap-keuken` (bevat alles). `main` is leeg.
- Publieke demo (`/`, `/demo`) en pilotpagina's (`/menu/<token>`) werken lokaal. 524 tests, `tsc`, eslint en `next build` zijn groen.
- Gebouwd: slimme weekkeuze (max 2 keukens), 56 recepten in 7 keukens, wisselen/keuken kiezen, bonusregels met begin- en einddatum, prijscontrole-tool, vraag "klopte het bedrag?" na bevestigen, privacy/voorwaarden zonder placeholders.
- **Nog niet online.** Repo is lokaal `git init` maar zonder commit (geen git-identiteit).
- Prijzen: snapshot van **2026-10-05**; in een steekproef van 40 producten zat die gemiddeld 1% naast de live AH-prijs. Checkjebon als bron is afgevallen (10% afwijking).
- AH heeft mijn browser na ~40 pagina's in 2 minuten geblokkeerd. Het rollende verversen start pas als dat weg is, rustig (~20 producten per keer).

## Visie (afgestemd met `/align`)
Voor familie, vrienden en LinkedIn-contacten die iets meer willen betalen voor boodschappen die goed lopen. Je kiest zelf gerechten (of laat ons verrassen), elk gerecht kan een "anker" zijn waar wij gerechten bij zoeken die verpakkingen opmaken. Eerlijke "ongeveer"-prijzen met datum, wat je meer betaalt voor je eigen keuze, en wat er overblijft. Geen HelloFresh-kopie, geen account, geen gezondheidsadvies.

## Launchlijst (akkoord eigenaar 2026-11-02, maximaal 5 items)
1. Aantal recepten kiezen (2–6, standaard 3). **Af voor rekenkern en demo** (`/demo?n=5`, prijs per portie); reviewer-punten verwerkt. *Nog te doen:* doorvoeren in de wekelijkse pilot (klantvoorkeur, bericht, `message.ts` zegt nog "3 maaltijden").
2. "Kies zelf" met overblijfsels en eerlijke vergelijking met de voordeligste mix. **Af in code** (`/demo/kies`, rekenkern `src/lib/pick.ts`, reviewer APPROVE en punten verwerkt, op de branches `night/2026-11-02/kies-zelf-*`). *Nog te doen:* eindcontrole in de browser van de laatste versie, en eigenaar beslist welke branches blijven.
3. Uitleg en stappen per gerecht, met foto. **Af in code**: `/demo/recept/[id]` (foto met label, ingrediënten, kosten alleen en bovenop je keuze, stappen, "past goed erbij"), 56 teksten (beschrijving, tijd, 4 tot 6 stappen) door AI geschreven en door een controleur nagelopen (26 recepten verbeterd). **Alle 56 AI-foto's staan in `public/recepten/`** (`npx tsx scripts/missing-images.ts` meldt 56 van 56). *Nog te doen:* eigenaar proeflees de stappen en tijden (ik kan niet proeven).
4. Filter vegetarisch/pescotarisch, "lust ik niet" (tot 3 ingrediënten), label "eiwitfocus", aantal personen.
5. Allergiemelding met feedbackvraag "welke allergie heb jij?" (nog géén allergiefilter).

## Backlog (na de lancering, met trigger)
- Allergie- en gym-modus uit AH-etiketten (kenmerken, ingrediënten, voedingswaarden staan op de AH-productpagina's). *Trigger:* feedback vraagt erom + één pagina met allergenen bekeken om het formaat te zien. Eisen: alleen filteren op gelezen etiketten, datum tonen, sterke disclaimer.
- Plakken-en-matchen van de bonuslijst (`ah.nl/bonus`, tekst plakken, wij matchen op onze producten). *Wacht op:* een voorbeeldtekst van de eigenaar.
- Eigen recepten toevoegen (formulier met ingrediënten uit onze lijst; opslag op de telefoon met "bewaar via link"). Receptvideo's/-tekst plakken met AI daarna (juridisch: gebruiker plakt zelf, link terug, geen bijschrift volledig opslaan).
- Vervangers voor merkproducten uit eigen recepten + zoeklink naar ah.nl voor wat we niet kennen. Catalogus eerst uitbreiden met de ~100 meest gebruikte ingrediënten.
- Rollende prijsverversing, vrijdagritme voor bonussen (zichtbaar vanaf vrijdag ±13:00, geldig ma t/m zo).
- Vegan, glutenvrij, lactosevrij (nu te weinig recepten), WhatsApp-versturen, Supabase met RLS.

## Open acties voor de eigenaar
- GitHub-repo aanmaken (en git-naam/e-mail voor de eerste commit doorgeven) en Vercel koppelen; variabelen: `WEEKMENU_OWNER_NAME`, `WEEKMENU_CONTACT_EMAIL`, `WEEKMENU_FEEDBACK_URL` (zie README).
- Feedbackformulier maken (Tally of Google Forms), met de vragen uit het gesprek.
- Antwoorden: eerste gebruiker (budgetstel of sporter), opslag van eigen recepten (telefoon of e-mail), akkoord op de launchlijst.
- Controleren: rode currypasta op het etiket (garnalenpasta?) bepaalt of de Thaise curry vegetarisch heet; kookstappen laten proeflezen.
- Zelf een AH-mandje openen met de demolink: gedaan, het mandje klopte.

## Beslissingen voor de eigenaar (uit de receptteksten)
- **Parmezaan en "vegetarisch":** parmezaan/grana padano wordt meestal met dierlijk stremsel gemaakt. 5 recepten met parmezaan staan nu als vegetarisch (de vlag in `data/recepten.json`, chip op de pagina). In de beschrijving staat het woord niet meer. Houden we de vlag, of noemen we het "vegetarisch (met parmezaan)"?
- **Kaassaus zonder bloem:** `nl-bloemkool-kaassaus` heeft geen bloem of maizena in de lijst, dus de saus is dun. Voeg bloem toe aan de ingrediënten, of hernoem naar "bloemkool met kaas uit de oven".
- **Tacos met wraps:** `mx-tacos-gehakt` heet "tacos" maar gebruikt wraps (taco shells staan niet in de catalogus). Hernoemen of taco shells toevoegen?
- **Keuze bij klikken op een recept:** wat je net aanvinkte maar nog niet met "Bereken mijn mandje" hebt gestuurd, gaat verloren als je op een recept klikt (geen JavaScript). Oplossing kan later met een klein stukje client-code.

## Open punten van reviewers (geen blokkers)
Verpakkingsgrootte wordt niet vergeleken in de prijscontrole, kapotte bonusdatum laat catalogus falen, herhaalde antwoorden niet begrensd, "Bedankt" ook bij niet-opgeslagen antwoord, uitschieters in afwijkingsstatistiek.
