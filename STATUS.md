# STATUS — bijgewerkt 2026-11-03 (item 1 af, item 2 af in code, alle 56 foto's)

## Waar staan we
- Publieke demo (`/`, `/demo`) en pilotpagina's (`/menu/<token>`) werken lokaal. 524 tests, `tsc`, eslint en `next build` zijn groen.
- Gebouwd: slimme weekkeuze (max 2 keukens), 56 recepten in 7 keukens, wisselen/keuken kiezen, bonusregels met begin- en einddatum, prijscontrole-tool, vraag "klopte het bedrag?" na bevestigen, privacy/voorwaarden zonder placeholders.
- **Nog niet online.** Repo is lokaal `git init` maar zonder commit (geen git-identiteit).
- Prijzen: snapshot van **2026-10-05**; in een steekproef van 40 producten zat die gemiddeld 1% naast de live AH-prijs. Checkjebon als bron is afgevallen (10% afwijking).
- AH heeft mijn browser na ~40 pagina's in 2 minuten geblokkeerd. Het rollende verversen start pas als dat weg is, rustig (~20 producten per keer).

## Visie (afgestemd met `/align`)
Voor familie, vrienden en LinkedIn-contacten die iets meer willen betalen voor boodschappen die goed lopen. Je kiest zelf gerechten (of laat ons verrassen), elk gerecht kan een "anker" zijn waar wij gerechten bij zoeken die verpakkingen opmaken. Eerlijke "ongeveer"-prijzen met datum, wat je meer betaalt voor je eigen keuze, en wat er overblijft. Geen HelloFresh-kopie, geen account, geen gezondheidsadvies.

## Launchlijst (akkoord eigenaar 2026-11-02, maximaal 5 items)
1. Aantal recepten kiezen (2–6, standaard 3). **Af voor rekenkern en demo** (`/demo?n=5`, prijs per portie, HelloFresh-vergelijking alleen bij 3); reviewer-punten verwerkt. *Nog te doen:* doorvoeren in de wekelijkse pilot (klantvoorkeur, bericht, `message.ts` zegt nog "3 maaltijden").
2. "Kies zelf" met overblijfsels en eerlijke vergelijking met de voordeligste mix. **Af in code** (`/demo/kies`, rekenkern `src/lib/pick.ts`, reviewer APPROVE en punten verwerkt, op de branches `night/2026-11-02/kies-zelf-*`). *Nog te doen:* eindcontrole in de browser van de laatste versie, en eigenaar beslist welke branches blijven.
3. Uitleg en stappen per gerecht, met een plek voor een foto. **Alle 56 AI-afbeeldingen staan in `public/recepten/`** (lijst in `src/lib/recipe-images.ts`, getest; `npx tsx scripts/missing-images.ts` meldt 56 van 56). Altijd tonen met label "AI-afbeelding"; kaart zonder foto als terugval. *Nog te doen:* uitleg, bereidingstijd en 4 tot 6 stappen per gerecht. De batchbestanden in `docs/chatgpt-fotos-deel-2/` zijn niet meer nodig; vragen per gerecht ("Maak nummer N, vierkant (1:1) ... geen blikken, potjes, verpakkingen of tekst") werkte beter dan vijf per gesprek.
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

## Open punten van reviewers (geen blokkers)
Verpakkingsgrootte wordt niet vergeleken in de prijscontrole, kapotte bonusdatum laat catalogus falen, herhaalde antwoorden niet begrensd, "Bedankt" ook bij niet-opgeslagen antwoord, uitschieters in afwijkingsstatistiek.
