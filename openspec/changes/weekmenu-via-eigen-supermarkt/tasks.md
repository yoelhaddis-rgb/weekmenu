## 1. Fase 0 — Verifiëren (vóór er iets anders gebouwd wordt)

- [x] 1.1 Test het AH `mijnlijst/add-multiple`-linkpatroon zelf: bouw een link met een paar productid's en controleer of dit daadwerkelijk items aan het mandje toevoegt in de AH-app.
  - Geverifieerd op 2026-10-02: de link laadt zonder login de echte "Je winkelmandje"-pagina (HTTP 200) en accepteert meerdere producten met aantallen. De gebruiker bevestigde op de eigen telefoon, ingelogd in de AH-app, dat `https://www.ah.nl/mijnlijst/add-multiple?p=395948:2&p=235203:1` 2x AH Spinazie kleinverpakking en 1x AH Biologisch Spinazie in het mandje zet. Details in `fase0-verificatie.md`.
- [x] 1.2 Stel handmatig 3-5 recepten samen die qua ingrediënten overlappen, reken de werkelijke AH-prijzen na, en bepaal of de besparing t.o.v. HelloFresh (~€7,58/portie) merkbaar is.
  - Italiaanse week (Pasta alla Norma, tomaat-mozzarellapasta, tomatenrisotto), 2 personen: €16,50 voor 9 hele AH-verpakkingen = €2,75 per portie (excl. AH-bezorging), tegenover HelloFresh €7,58 per portie excl. bezorging (€8,58 incl.). Ruim 60% goedkoper op deze week. Prijslijst, datum en beperkingen staan in `fase0-verificatie.md`.
  - Kanttekening: alleen kernproducten (geen ui, zout, bouillon), de beste van 7 voorbeeldweken, en dit toetst AH tegenover HelloFresh, niet de optimalisatie zelf (zie 3.9).
- [x] 1.3 Documenteer de uitkomst van 1.1 en 1.2 — ga niet door naar Fase 1 als de link niet werkt of de besparing verwaarloosbaar blijkt.
  - Besluit: doorgaan naar Fase 1. De besparing is groot en de link werkt end-to-end in een ingelogde AH-sessie. Vastgelegd in `fase0-verificatie.md`.

## 2. Fase 1 — Plannen (MVP-scope)

- [x] 2.1 Stel de receptenpool samen (~30-50 recepten, verdeeld over meerdere keuken-families, geïnspireerd op bewezen-populaire recepten en algemeen bekende bronnen).
  - Uitgebreid op 2026-10-30 naar 56 recepten (8 per keuken, 29 vegetarisch; Nederlands van 1 naar 3 vegetarische), alleen met ingrediënten uit de bestaande prijssnapshot zodat er geen prijzen verzonnen zijn. Na review: rundbouillon uit de catalogus (vegetarische recepten mochten het kiezen) met een datatest die dat in het algemeen bewaakt, en enkele hoeveelheden bijgesteld. Open: controleer op het etiket of de rode currypasta garnalenpasta bevat (relevant voor `vegetarisch` bij de Thaise groentecurry); de app toont nog geen allergeneninformatie. Eerste versie: 35 recepten in 7 keukens (Italiaans, Aziatisch, Mexicaans, Nederlands, Grieks, Indiaas, Turks), 5 per keuken, in `data/recepten.json`. Eigen samenstelling van algemeen bekende gerechten, zonder bronvermelding per recept. Let op: de pool is onevenwichtig qua dieet (Nederlands heeft 1 vegetarisch recept); aan te vullen bij uitbreiding.
- [x] 2.2 Label elk ingrediënt in de pool als staple (merkflexibel) of gerecht-bepalend (niet-flexibel).
  - Gedaan voor de huidige 63 ingrediënten in `data/ingredienten.json`; herhalen bij uitbreiding van de pool.
- [x] 2.3 Label elk ingrediënt met een houdbaarheidsklasse (droog/koelkast/vers) en een geschatte cooldown-periode per klasse.
  - Gedaan; cooldowns (vers 0, koelkast 14, droog 90 dagen) zijn aannames die in de pilot worden bijgesteld. Verpakkingsgroottes met bron "indicatief" moeten door scraperdata worden vervangen.
- [x] 2.4 Leg het overlap-algoritme-ontwerp vast: keuken-clustering per week, verpakkingsgrootte-matching, houdbaarheidslogica, bonusvoorkeur.
  - Vastgelegd in design.md, sectie "Algoritme-ontwerp (Fase 1)", inclusief voorraadmodel, reviewdrempel en bevindingen uit een data-check van de pool.
- [x] 2.5 Bepaal de exacte vorm van de mobielvriendelijke reviewflow (PWA / lichte webview / anders) — zie open vraag in design.md.
  - Besloten: mobile-first webpagina via een tokenlink in het WhatsApp-bericht (design.md, beslissing 9).
- [x] 2.6 Laat de resultaten van Fase 0 en 1 onafhankelijk reviewen en verwerk de bevindingen.
  - Reviewer-agent: geen blokkerende fouten, wel inconsistenties in houdbaarheidsregels, verouderde tekst, ontbrekende requirements en een scheve besparingsvergelijking. Allemaal verwerkt in proposal, design, specs, data en `fase0-verificatie.md`.

## 3. Fase 2 — Bouwen (pilot-versie)

- [x] 3.1 Implementeer het weekmenu-optimalisatie-algoritme volgens `specs/weekmenu-optimalisatie`.
  - Gedaan, test-first, in `src/lib/algorithm/` (packages, basket, pantry, select, review, dates). 82 tests groen (`npm test`), TypeScript en lint schoon. Een reviewer-agent vond randgevallen (28-dagengrens, cooldown-grens, crash bij ontbrekend product, oneindige lus bij verpakkingsgrootte 0, ontbrekende besparingsfunctie); die zijn opgelost en getest.
  - Draait op echte data met synthetische prijzen (EUR 1 per verpakking): een simulatie van 12 weken geeft elke week een menu met wisselende keuken. Echte prijzen volgen met 3.2.
- [x] 3.2 Bouw de lichte, niet-robuuste scraper voor AH-prijzen/verpakkingen/bonussen van de kandidaatproducten van alle ingrediënten in de pool, en breid de catalogus uit naar een lijst kandidaatproducten per ingrediënt (design.md, beslissing 8).
  - Uitgevoerd als handmatige snapshot, niet als scraper: ah.nl weigert gewone servercalls ("Access Denied", bot-bescherming) en AH heeft geen officiële API; bot-bescherming wordt niet omzeild. Op 2026-10-05 zijn de prijzen van alle 63 ingrediënten via de browser uitgelezen en vastgelegd in `data/producten.json` (1 tot 3 kandidaatproducten per ingrediënt, met numerieke AH-id's en maten in de ingrediënteneenheid; bonusprijzen zijn bewust niet opgenomen omdat de einddatum onbekend was en sommige acties dezelfde dag afliepen). Geladen via `loadCatalog()` in `src/lib/data.ts`, met tests.
  - Gevolg: de prijzen moeten elke week opnieuw worden vastgelegd (zie 3.12). Een reviewer-agent controleerde de snapshot; gecorrigeerd: een currypasta als "currypoeder" weggehaald, voorgesneden/diepvries-varianten (boerenkool deelblokjes, broccoliroosjes) als terugval gemarkeerd, verse boerenkool (150 g per zak) toegevoegd en een onduidelijke minipita vervangen. Eenheidsprijzen van de dubbelzinnig genoemde producten zijn nagelopen en kloppen met AH.
- [x] 3.3 Implementeer de AH-mandje-vulling via deep link volgens `specs/ah-mandje-vulling`, inclusief de controle vóór verzending en de afvinklijst als fallback.
  - Deels gedaan: `src/lib/ah.ts` bouwt de geverifieerde `add-multiple`-link uit een mandje (getest, inclusief validatie). De controle vóór verzending staat in `preflight` (`src/lib/weekly/menu.ts`): een verouderde prijssnapshot is een fout en blokkeert het genereren, een optie zonder mandje of een niet te tonen besparing zijn waarschuwingen. Elke optie heeft een `shoppingList`; de afvinklijst staat als uitklapbaar blok op de menupagina. Of de link ook echt werkt bij AH kan niet automatisch worden getest (bot-bescherming), dus de wekelijkse controle op een telefoon blijft handmatig.
- [x] 3.4 Bouw de vrijdagmelding-flow (menu + geschatte besparing) volgens `specs/vrijdag-flow`.
  - Deels gedaan: `src/lib/savings.ts` berekent de besparing per portie volgens beslissing 11 (referentie in `data/referentie.json`, niets tonen bij een prijs ouder dan 30 dagen). De servicelaag staat in `src/lib/weekly/service.ts`: klant aanmaken, weekmenu genereren met tokenlink (hash opgeslagen, 7 dagen geldig), token controleren, alternatief kiezen, voorraad corrigeren, bevestigen. Opslag: geheugen en bestand (`src/lib/store/`). De berichttekst staat in `src/lib/weekly/message.ts` en de vrijdagjob in `src/lib/weekly/friday.ts` (CLI: `npm run weekmenu -- friday`, print de berichten; versturen via WhatsApp volgt in 3.11).
- [x] 3.13 Versoepel de keukenregel: hoogstens 2 keukens per menu, variatie als zachte voorkeur, alternatieven die echt verschillen en een wisselknop per recept met meerprijs en extra verspilling (design.md, beslissing 3).
  - Gebouwd en getest (`selectWeek`, `src/lib/weekly/swap.ts`, wisselsectie op de menupagina) en in de browser doorlopen. Meting in `besparing-meting.md`. Daarna toegevoegd: de klant kiest zelf zijn keuken(s) (`src/lib/weekly/cuisines.ts`, keuzeformulier op de menupagina), onthouden voor volgende weken; getest en in de browser doorlopen.
- [x] 3.5 Bouw de reviewpagina via een tokenlink, met de opt-out reviewstap (substituties + pantry-aannames) als lichte mobielvriendelijke weergave.
  - De logica staat klaar en is getest (`getMenuView`, `setNotInStock`, `rejectSubstitutions`, `chooseOption`, `completeOnboarding`, `confirmMenu`, allemaal op het token). De pagina staat op `/menu/[token]` (mobile-first: menu, alternatieven, besparing met datum, review, checklist, knop naar AH, afvinklijst), met server actions in `actions.ts`. Beveiliging: headers (`src/lib/web/security.ts`: no-referrer, no-store, noindex), rate limiting per IP (`guard.ts`, extra streng op ongeldige tokens) en meldingen via vaste codes in de URL, nooit vrije tekst. In de browser op telefoonformaat doorlopen, inclusief doorsturen naar de AH-link.
- [x] 3.6 Publiceer een privacybeleid en algemene voorwaarden vóór de eerste pilotklant.
  - Gedaan: privacy en voorwaarden beschrijven de demo (niets bewaard) en de pilot; naam en contactadres komen uit omgevingsvariabelen (`WEEKMENU_OWNER_NAME`, `WEEKMENU_CONTACT_EMAIL`). Niet juridisch getoetst; dat blijft nodig vóór pilotklanten met WhatsApp.
  - Conceptpagina's staan op `/privacy` en `/voorwaarden`, met een zichtbare conceptmelding en placeholders ([NAAM / BEDRIJF], [E-MAILADRES], bewaartermijn). Nog invullen en juridisch laten toetsen; daarom nog niet afgevinkt. Verwijderen kan nu via `npm run weekmenu -- delete --klant <id>` (`deleteCustomer` in beide opslagvormen, ook gebeurtenissen). Open: stoppen via een WhatsApp-antwoord is niet gebouwd (alleen `optOut` via de CLI).
- [ ] 3.7 Bouw basis-analytics in (welke stappen doorlopen klanten, waar haken ze af).
  - Gebouwd en getest, nog niet door een reviewer gehaald of in de browser geprobeerd: gebeurtenissenlogboek per klant (`src/lib/analytics.ts`, `weekly/events.ts`, `weekly/tracking.ts`), zonder IP, wordt bij verwijderen van een klant mee verwijderd. Rapport via `npm run weekmenu -- stats`. Beperkt tot 500 gebeurtenissen per klant en eenmaal per stap per menu. Let op: "pagina geopend" kan te hoog zijn door linkvoorbeelden.
- [ ] 3.8 Bouw het losse willingness-to-pay-signaal (geen echte betaling, alleen peilen).
  - Peiling staat op de menupagina na bevestigen (`answerWillingness`, vaste antwoorden); resultaat in `stats`. Nog niet in de browser bekeken.
- [x] 3.9 Meet de besparing van de optimalisatie zelf: bereken met scraperprijzen de mandjekosten van de beste combinatie tegenover de gemiddelde combinatie per keuken, en leg het resultaat vast.
  - Gemeten met de gecorrigeerde snapshot van 2026-10-05 (zonder bonussen), zie `besparing-meting.md`: de beste week kost gemiddeld EUR 21,35 (EUR 3,56 per portie) tegenover EUR 25,40 voor de gemiddelde combinatie, dus 16% (11 tot 24% per keuken). Tegenover HelloFresh (EUR 7,58 per portie) is de beste week gemiddeld 53% goedkoper, de gemiddelde combinatie 44% en de duurste 35%; het grootste deel van dat verschil komt van AH tegenover een maaltijdbox, niet van de optimalisatie.
- [x] 3.10 Bouw de cold-start-checklist met staples en het voorraadmodel (design.md, beslissingen 4 en 10).
  - Logica gebouwd en getest: `coldStartChecklist` (de 12 vaakst gebruikte houdbare staples), `stockFromChecklist` en `completeOnboarding`, het voorraadmodel in `src/lib/algorithm/pantry.ts` en `confirmMenu` (het gekozen mandje telt als aankoop). De checklist staat bovenaan de menupagina zolang de klant hem niet heeft ingevuld.
- [ ] 3.11 Regel de WhatsApp-opt-in en een goedgekeurde berichtsjabloon vóór de eerste pilotklant.
  - Nog niet gebouwd. Voor een publieke demo is dit niet nodig; pilotklanten krijgen voorlopig de link via een handmatig bericht.
  - Deels gedaan: toestemming (tijdstip) en een geldig E.164-telefoonnummer worden vastgelegd en afgedwongen via `canSendWhatsApp`. Het versturen zelf, de berichtsjabloon en een opt-out volgen.
- [ ] 3.12 Leg elke week de AH-prijzen opnieuw vast (nu handmatig via de browser) en zet de bonusprijzen van die week in `data/producten.json`; onderzoek in de pilot of een betaalde databron (Pepesto, Apify) dit kan overnemen (zie ook 5.3).
  - Deels gedaan: de bewaking is gebouwd en getest (`assertSnapshotFresh` weigert een snapshot ouder dan 7 dagen, bonussen tellen alleen met een einddatum) en de procedure staat in `README.md`. Nog te doen: de bewaking aanroepen vóór de vrijdagmelding.

## 4. Fase 3 — Pilot

- [ ] 4.1 Werf pilotklanten (gebruiker doet dit zelf).
  - Voorbereiding: publieke demo op `/demo` met feedbackknop (`WEEKMENU_FEEDBACK_URL`); zie README, "Demo online zetten".
- [ ] 4.2 Draai de wekelijkse cyclus en verzamel feedback op: besparing, gebruiksgemak, correctheid van substituties/pantry-aannames.
- [ ] 4.3 Peil willingness-to-pay na een paar weken.
- [ ] 4.4 Evalueer of de kernbelofte (merkbare besparing, weinig frictie) standhoudt.

## 5. Fase 4 — Plannen (na de pilot)

- [ ] 5.1 Beslis op basis van pilotresultaten: doorbouwen naar een eigen abonnementsmodel, met instant en eerlijk op te zeggen/pauzeren abonnement.
- [ ] 5.2 Prioriteer vervolgfeatures op basis van pilotfeedback: trending-recepten, grotere receptenpool, eventueel Jumbo.
- [ ] 5.3 Onderzoek of een bestaande NL-boodschappen-prijsdata-API de eigen scraper kan vervangen.

## 6. Fase 5 — Bouwen (schaalversie)

- [ ] 6.1 Implementeer het abonnementsmodel met een directe, eerlijke cancel/pause-flow.
- [ ] 6.2 Bouw de "trending recepten"-feature op basis van echte gebruiksdata (niet redactionele curatie).
- [ ] 6.3 Breid de receptenpool uit.

## 7. Fase 6 — Launch + marketing

- [ ] 7.1 Start TikTok-content ("HelloFresh vs. mijn AH-mandje"-vergelijking, video-vorm — bij ons onderzoek in september 2026 vonden we niemand die dit als video doet).
- [ ] 7.2 Zet micro-influencer-seeding op (meerdere kleine creators, niet één grote naam).
- [ ] 7.3 Bouw een affiliate-/referral-programma.

## 8. Later (niet gepland, bewust uitgesteld)

- [ ] 8.1 Video-import vanuit TikTok/Instagram (recept-extractie via transcriptie + LLM).
- [ ] 8.2 User-submitted recepten (met moderatie).
