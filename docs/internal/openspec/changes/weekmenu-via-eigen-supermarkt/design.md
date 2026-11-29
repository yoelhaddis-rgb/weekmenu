## Context

Greenfield project (Next.js 15 / Supabase / TypeScript, nog geen bestaande code). De keuzes hieronder komen voort uit een concurrentieonderzoek op SlimMandje, WeekKok, Menutos en HelloFresh (september 2026) — elke beslissing verwijst naar het bewijs dat 'm onderbouwt. Harde randvoorwaarde vanaf het begin: geen toegang tot supermarkt-accounts van klanten, geen opslag van wachtwoorden of betaalgegevens.

## Goals / Non-Goals

**Goals:**
- Bewijzen dat een wekelijks menu, geoptimaliseerd op AH-verpakkingsgrootte-overlap, een merkbare besparing oplevert t.o.v. HelloFresh en t.o.v. een niet-geoptimaliseerde combinatie van dezelfde recepten.
- Een bijna-één-tik ervaring: van vrijdagmelding naar gevuld AH-mandje.
- Geen enkele vorm van accounttoegang of credential-opslag bij Albert Heijn.

**Non-Goals (voor deze pilot):**
- Geen Jumbo- of Plus-ondersteuning.
- Geen video-import vanuit TikTok/Instagram.
- Geen user-submitted recepten.
- Geen affiliate- of referral-marketing.
- Geen geautomatiseerde, langdurig onderhouden scraper: de pilot draait op een wekelijkse handmatige prijssnapshot.
- Geen exacte tracking van wat de klant echt in huis heeft: de app schat op basis van geadviseerde aankopen en recepthoeveelheden, nooit met zekerheid.

## Decisions

### 1. Mandje-vulling via publieke deep link (Route A), niet via account-automatisering
**Keuze**: het `ah.nl/mijnlijst/add-multiple`-linkpatroon, geopend in de eigen, al-ingelogde AH-app van de klant.
**Alternatief overwogen**: server-side automatisering die namens de klant inlogt op hun AH-account.
**Waarom niet**: vereist opslag/verwerking van klant-wachtwoorden — een securityrisico en aansprakelijkheid die niet in verhouding staat tot een pilot, en een voor AH veel makkelijker te detecteren en te blokkeren patroon (afwijkende inlogpatronen) dan een publieke link.
**Bewijs**: de link is op 2026-10-02 door de gebruiker geverifieerd op een telefoon, ingelogd in de AH-app: meerdere producten met aantallen werden correct toegevoegd. Concurrent SlimMandje werkt volgens zijn eigen voorwaarden en privacybeleid zonder AH-inloggegevens en zonder formele AH-samenwerking (eigen opgave op slimmandje.nl: 15.000+ gebruikers; 4,5-4,6★ in de App Store en Play Store, steekproef september 2026).

### 2. Verpakkingsgrootte-bewuste overlap, niet alleen ingrediëntnaam-matching
**Keuze**: het algoritme rekent met daadwerkelijke AH-verpakkingsgroottes (bv. "1 zak spinazie à 200 g dekt precies 2 recepten met elk 100 g"), niet alleen "dit ingrediënt komt in meerdere recepten voor."
**Waarom**: de dichtstbijzijnde concurrent, WeekKok, claimt "slimme combinaties met overlappende ingrediënten," maar hun eigen blog instrueert de gebruiker om zelf op verpakkingsgrootte te letten. Dat is een aanwijzing (geen bewijs) dat hun algoritme dit niet doet; de tekst op hun site is de enige bron en we konden hun app niet inzien. Het onderscheid is dus waarschijnlijk, niet bevestigd.

### 3. Hoogstens 2 keukens per week, variatie als voorkeur en vrij wisselen
**Keuze**: de 3 recepten van een week komen uit hoogstens 2 keukens (instelbaar, `maxCuisines`). Afwisseling tussen weken is een zachte voorkeur: een recept uit een keuken van het vorige menu (binnen 10 dagen) krijgt een straf van EUR 0,75 in de rangschikking, geen verbod. Bij gelijke score wint het menu met minder keukens. De klant mag zelf een recept uit het gekozen menu wisselen voor elk ander recept en ziet daarbij de meerprijs en de extra verspilling aan verse producten.
**Waarom (gemeten, 2026-10-07)**: de eerdere regel "alle 3 uit één keuken" en "elke week een andere keuken" was een stand-in voor overlap, maar overlap hangt aan gedeelde ingrediënten, niet aan de keukennaam. Op de 6545 combinaties van 3 uit 35 recepten: het beste menu met 2 keukens scoort 2% slechter dan het beste met 1 keuken (score = mandjekosten plus verspilde waarde van verse producten), met 3 keukens 14%; houdbare producten (rijst, pasta, olie, blik) lopen toch over keukens heen. Dwang tot een andere keuken per week kostte over 4 weken EUR 78,33 tegenover EUR 67,93 met de zachte voorkeur (-13%), en in een simulatie van 12 weken kwam dezelfde keuken in 2 van de 11 overgangen terug (eenmalig gemeten op de snapshot van 2026-10-05; niet vastgelegd in een test, die alleen bewaakt dat het zelden gebeurt).
**Keuze van de klant**: de klant kan zelf bepalen uit welke keuken(s) het menu bestaat: "Verras me" (standaard), "Eén keuken" (zelf gekozen, of de voordeligste) of "Twee keukens" (zelf gekozen; in elk menu komen beide voor). De keuze staat op de menupagina, stelt het menu van die week ter plekke opnieuw samen (zelfde link, met de voorraadcorrecties) en wordt onthouden voor de volgende weken (`cuisinePreference`, `setCuisinePreference`). Met een gekozen keuken doen alleen recepten daaruit mee; is er te weinig keus, dan komt er een melding en blijft het huidige menu staan, en vervalt zo nodig de 4-wekenuitsluiting voor die keuken. Een keuken van 5 recepten levert daardoor om de week hetzelfde tweetal menu's op (gesimuleerd) en alleen in de eerste week alternatieven; dat is het gevolg van een kleine pool en verdwijnt met meer recepten. Bij de vrijdagjob valt een voorkeur die geen menu oplevert terug op een menu zonder voorkeur, met een waarschuwing. Een keuze samenstellen telt de geschiedenis vanaf de datum van het menu (`historyDate`) en laat voorraad die de klant niet heeft buiten beschouwing. Dezelfde keuze nog eens opslaan verandert niets; een andere keuze zet de gekozen optie terug op de beste en laat eerdere wissels vervallen.
**Risico**: willekeurig mixen is duur (gemiddeld EUR 29,89 bij 2 keukens en EUR 32,96 bij 3, tegenover EUR 25,40 bij 1), omdat verse ingrediënten dan half overblijven. Daarom blijft het algoritme het voorstel doen en toont de wisselknop de prijs per wissel, in plaats van de klant blind te laten kiezen.
**Grens**: één simulatie; de uitkomst kan met een andere pool of andere prijzen verschuiven. Herhaald met 56 recepten (zie `besparing-meting.md`): het beste menu met 2 keukens is dan 6,8% duurder dan het beste met 1 keuken, met 3 keukens 19%: de conclusie (twee keukens zijn goedkoop, drie niet) houdt stand, maar het voordeel van mixen is kleiner dan bij 35 recepten.

### 4. Twee houdbaarheidsklassen en een minimaal voorraadmodel
**Keuze**: bederfelijke ingrediënten (klasse vers) moeten binnen dezelfde week overlappen. Houdbare ingrediënten (klasse koelkast of droog) mogen over weken heen overlappen, met een cooldown (koelkast 14 dagen, droog 90 dagen; aannames die de pilot bijstelt).
**Voorraadmodel**: de app noteert wat het zelf adviseerde te kopen en hoeveel de recepten daarvan verbruiken. Het restant van een houdbaar ingrediënt in g/ml/stuk dekt binnen de cooldown de behoefte van volgende weken; is het restant te klein, dan komt er een nieuwe verpakking in het mandje. Aangebroken blikken en zakjes (eenheid blik/zakje) tellen niet mee, die gelden als bederfelijk.
**Waarom**: voorkomt onnodige dubbele aankopen (sojasaus van drie weken terug) en vergroot het aantal bruikbare overlap-combinaties.
**Grens**: dit is een schatting op basis van advies, geen waarheid over de keuken van de klant (zonder accounttoegang weten we niet wat er echt is gekocht of gebruikt). Zie beslissing 10 voor de cold start.

### 5. Merk/productflexibiliteit voor staple-ingrediënten, voorkeur voor bonusproducten
**Keuze**: een recept vraagt om een generiek ingrediënt ("boter"), niet om een specifiek AH-artikel; bij het vullen van het mandje kiest het algoritme welk concreet product dat wordt, met voorkeur voor wat die week in de bonus is.
**Waarom**: zonder merkflexibiliteit is overlap tussen recepten zeldzaam (toevallig hetzelfde merk+maat nodig hebben). Met flexibiliteit combineert de bonus-eis natuurlijk met de overlap-eis.
**Grens**: alleen staple-ingrediënten (type staple in de catalogus) zijn merk- en productvrij inwisselbaar; gerecht-bepalende ingrediënten (type bepalend) niet zonder review.

### 6. Confidence-based, opt-out substitutie-review
**Keuze**: vlak vóór het mandje gevuld wordt, toont de app alleen de twijfelgevallen (onzekere substituties, pantry-aannames) ter bevestiging; de rest gebeurt stilzwijgend.
**Waarom**: houdt de belofte van "bijna één tik" overeind terwijl het toch een vangnet biedt voor de gevallen waar een aanname fout kan zijn.
**Consequentie**: vereist een lichte, mobielvriendelijke tussenweergave (zie beslissing 9).

### 7. Handmatig gecureerde receptenpool voor de pilot
**Keuze**: 56 recepten in 7 keuken-families (8 per keuken; begonnen met 35 en op 2026-10-30 met 21 uitgebreid, alleen met ingrediënten die al in de prijssnapshot zitten, 29 vegetarisch), een eigen samenstelling van algemeen bekende gerechten. Er is geen bronvermelding per recept; we nemen geen recepttekst over, alleen de ingrediëntcombinatie.
**Waarom**: op pilotschaal is handmatige curatie sneller te bouwen én te vertrouwen dan scraping of AI-video-import (SlimMandje's aanpak — bewezen, maar een apart deelproject). Uitgesteld naar een latere groeifase.
**Let op**: de pool is onevenwichtig qua dieet (Nederlands heeft maar 1 vegetarisch recept). De vlag `vegetarisch` bestaat voor een latere dieetfilter, maar wordt in de pilot niet gebruikt.

### 8. Wekelijkse handmatige prijssnapshot voor de pilot
**Keuze**: de AH-prijzen, verpakkingsgroottes en producten van alle ingrediënten in de actieve pool (nu 63 generieke ingrediënten, elk met 1 tot 3 kandidaatproducten) staan in `data/producten.json`, handmatig uitgelezen via de browser. ah.nl weigert gewone servercalls (bot-bescherming) en AH heeft geen officiële API; die bescherming wordt niet omzeild.
**Bewaking**: prijzen en bonussen wisselen wekelijks. `assertSnapshotFresh` weigert een snapshot ouder dan 7 dagen, en een bonusprijs telt alleen met een einddatum (`bonusGeldigTot`) die nog niet verstreken is. De snapshotdatum en bron staan in `_meta` en zijn op te vragen via `snapshotInfo()`.
**Datamodel**: per ingrediënt een lijst kandidaatproducten (AH-id, naam, maat in de ingrediënteneenheid, prijs, optioneel bonus en `primary`), waaruit het algoritme kiest. Eenheidsconversies (bijvoorbeeld 1 bol knoflook = 10 tenen) staan als aannames in `_meta.aannames`.
**Alternatief te onderzoeken**: een betaalde NL-prijsdata-API (zoals Pepesto of een Apify-scraper; Menutos gebruikt vermoedelijk iets vergelijkbaars, afgeleid uit hun voorwaarden, niet bevestigd) die de wekelijkse handmatige stap vervangt. Geen blocker voor de pilot (zie taak 3.12 en 5.3).

### 9. Reviewflow als mobielvriendelijke webpagina via een tokenlink
**Keuze**: de vrijdagmelding (WhatsApp) bevat één link naar een snelle, mobile-first webpagina (PWA-stijl, geen aparte app, geen login). De link bevat een persoonlijk token per klant per week dat na afloop van die week verloopt. Op de pagina staan het menu, de besparing, alleen de twijfelgevallen (opt-out) en als laatste knop de AH-mandjelink.
**Alternatieven overwogen**: WhatsApp-knoppen (maximaal 3 knoppen, geen aanvinklijst), een native app (te zwaar voor een pilot).
**Waarom**: past bij de wens dat het op de telefoon soepel voelt zonder zware losse pagina; tokenlinks vermijden accounts en wachtwoorden in de pilot. Later uit te breiden met "toevoegen aan beginscherm" en pushmeldingen.
**Kanaal**: WhatsApp vereist een expliciete opt-in van de klant en een goedgekeurde berichtsjabloon; dit regelen we vóór de eerste pilotklant. De toestemming (tijdstip) en een geldig telefoonnummer worden vastgelegd; `canSendWhatsApp` is de verplichte controle vóór elk bericht.
**Beveiliging van de link**: het token is 256 bit onraadbaar en alleen de SHA-256-hash wordt opgeslagen; opzoeken gaat op die hash. Elke wijziging (kiezen, voorraad corrigeren, vervanging afwijzen, onboarding, bevestigen) neemt het token, niet een menu-id, en wordt geweigerd bij een ongeldig, verlopen of vervangen menu, en na bevestiging. Pagina's krijgen alleen `getMenuView`: geen telefoonnummer, voorraad, geschiedenis, token of interne id's. Een pagina moet `Referrer-Policy: no-referrer` en `Cache-Control: no-store` sturen, het token nooit loggen, en de publieke route begrenzen. Een verlopen of vervangen link toont alleen een melding; het nieuwe menu staat in het WhatsApp-bericht, want het nieuwe token is nergens leesbaar opgeslagen.

### 10. Cold start en de definitie van "aankoopgeschiedenis"
**Keuze**: omdat we geen toegang hebben tot AH-accounts, telt het gekozen mandje als aankoop zodra de klant doorklikt naar AH (`confirmMenu`, eenmalig per menu; aannemelijk, niet bevestigd). Klikt hij niet door, dan gaat er niets in de voorraad. Bij eerste gebruik krijgt de klant een korte checklist met staples ("heb je al olijfolie, sojasaus, rijst...?") zodat de eerste week de besparing niet overschat; elke aanname is te corrigeren in de reviewstap.
**Waarom**: zonder deze stap koopt een nieuwe klant in week 1 alle staples en lijkt het menu duurder dan het daarna is; met een verkeerde aanname loopt de klant tegen een ontbrekend ingrediënt aan.

### 11. Besparing eerlijk berekenen
**Keuze**: de getoonde besparing is per portie en vergelijkt twee bedragen zonder bezorgkosten: de HelloFresh-referentie (EUR 45,50 voor 2 personen en 3 maaltijden = EUR 7,58 per portie; incl. bezorging EUR 51,49 = EUR 8,58 per portie, gecontroleerd 2026-09-29) en onze mandjekosten per portie exclusief AH-bezorging. De toelichting noemt datum, bron en de aannames (kernproducten, AH-bezorgkosten apart). Nooit vergelijken met een introductiekorting.
**Waarom**: een claim richting HelloFresh moet controleerbaar en actueel zijn (vergelijkende reclame), en een scheve vergelijking schaadt het vertrouwen op het moment dat de klant het narekent.

### 12. Opslag en gelijktijdigheid
**Keuze**: een `Store`-interface met een geheugenversie (tests) en een bestandsversie (pilot, enkele server en enkel proces). Read-modify-write per klant loopt achter één slot (`KeyedMutex`), zodat twee gelijktijdige acties of een dubbele klik nooit een wijziging verliezen en een bevestiging maar één keer telt. Id's worden gevalideerd (geen namen uit het prototype, geen onveilige tekens) en een tokenhash is uniek.
**Beperking**: dit werkt niet over meerdere servers of serverless-instanties en de bestandsopslag is geen database. Zodra Supabase komt, vervangen databasetransacties het slot; de SQL-tabellen met row-level security volgen dan.
**Eén menu per geldigheidsperiode**: een tweede menu binnen de 7 dagen van het eerste (dus ook op een andere dag van dezelfde week) kan alleen met `replace`, waarna de oude link niet meer werkt; een bevestigd menu kan niet meer worden vervangen. Genereren loopt onder het slot, zodat twee gelijktijdige pogingen maar één menu opleveren.
**Prijzen wijzigen tijdens de geldigheid**: een wijziging (voorraad corrigeren, vervanging afwijzen, onboarding) herprijst het menu op zijn plaats met de huidige prijssnapshot; het token blijft werken en `repriced` meldt dat. Alleen een zelf verouderde nieuwe snapshot, een niet meer leverbaar product of een verdwenen recept blokkeert, met een duidelijke melding in plaats van een fout. Kiezen en bevestigen boeken af op het opgeslagen mandje en zijn niet afhankelijk van nieuwe prijzen. Een bonus die midden in de week afloopt kan het mandje bij de volgende wijziging stilletjes duurder maken; dat accepteren we voor de pilot.
**Crashveiligheid**: bevestigen slaat eerst de klant op, met het menu-id in `settledMenuIds`, en dan het menu; een nieuwe poging boekt niet opnieuw af. De onboarding slaat eerst het menu op en pas daarna de klant, zodat een crash ertussen bij een nieuwe poging gewoon opnieuw wordt doorgerekend. De bestandsopslag deelt één wachtrij per map en schrijft via een uniek tijdelijk bestand.
**Afgewezen vervangingen en de besparing**: een afgewezen vervangend product staat niet in het mandje, maar telt wel mee voor de besparingsvergelijking, zodat de claim niet wordt opgeblazen. `resolveMenu` geeft nooit de klant terug; pagina's gebruiken `getMenuView`.

## Algoritme-ontwerp (Fase 1)

**Invoer**: receptenpool en ingrediëntencatalogus (`data/`), per ingrediënt de kandidaat-AH-producten met prijs, verpakkingsgrootte en bonusstatus (de wekelijkse snapshot in `data/producten.json`), en het voorraadmodel van de klant (beslissing 4 en 10).

**Stappen per week**:
1. **Recepten uitsluiten**: recepten van de afgelopen 4 weken zijn uitgesloten (tot en met 28 dagen terug, dus ook het 4e vorige menu bij een wekelijkse cadans).
2. **Combinaties genereren**: alle combinaties van 3 recepten met hoogstens 2 keukens (35 recepten gaven 6545 combinaties, 56 recepten 27720 en ruim 9400 met die grens; brute force is prima, de langste week duurde 0,25 seconde). Is er geen enkele mogelijke combinatie, dan vervalt eerst de 4-wekenuitsluiting, te beginnen bij de langst geleden voorgestelde recepten.
3. **Behoefte optellen** per generiek ingrediënt, minus het geschatte restant uit het voorraadmodel voor houdbare ingrediënten (droog, koelkast) binnen de cooldown. Verse ingrediënten worden nooit gedekt door een eerdere week.
4. **Producten kiezen**: per ingrediënt het goedkoopste aantal verpakkingen dat de behoefte dekt, met bonusprijzen meegeteld. Staples mogen over alle merken kiezen, bepalende ingrediënten alleen uit hun aangewezen product(en).
5. **Score** = mandjekosten + verspilde waarde van verse ingrediënten (onbenutte fractie × pakprijs). Houdbare restanten tellen niet als verspilling, ze gaan naar het voorraadmodel. De rangschikking is de score plus EUR 0,75 per recept uit een keuken van het vorige menu; bij gelijke rangschikking wint minder keukens, daarna alfabetisch. Lager is beter.
6. **Keuzevrijheid**: de app toont de beste combinatie plus twee alternatieven binnen een marge van de beste rangschikking (15%, met een ondergrens van EUR 0,50). Alternatieven moeten echt anders zijn: eerst die met hoogstens 1 recept gemeen met het menu en met elkaar, daarna aangevuld. Daarnaast kan de klant per recept wisselen voor elk ander recept (`getSwapSuggestions`, `swapRecipe`), met de meerprijs en extra verspilling erbij. Zo wordt overlap-optimalisatie geen dwang.
7. **Uitvoer**: menu, mandje (product-id's en aantallen voor de `add-multiple`-link), besparing volgens beslissing 11, en een reviewlijst met twijfelgevallen.

**Zekerheid voor de reviewlijst**: een merkswap van een staple is hoge zekerheid (geen review); een alternatief voor een bepalend ingrediënt is lage zekerheid (wel review); een pantry-aanname is lage zekerheid zodra minstens 50% van de cooldown is verstreken (grens inclusief). Voorraad telt van dag 0 tot de cooldown; op de cooldown-dag zelf (dag 14 of dag 90) is die verlopen. Bij een wekelijkse cadans, met de aankoopweek als week 1, komt een koelkast-aanname dus in week 2 in de review (7 van 14 dagen) en is hij in week 3 (dag 14) verlopen; een droge aanname komt vanaf week 8 in de review (49 van 90 dagen).

**Ontbrekende producten**: een combinatie waarvan een ingrediënt geen leverbaar kandidaatproduct heeft valt af. Blijft er geen enkele combinatie over, dan is er geen menu (`null`). Een ingrediënt dat niet in de catalogus staat is een datafout en geeft een fout.

**Invoercontrole**: verpakkingsgroottes en prijzen moeten eindig en positief zijn, datums hebben het formaat YYYY-MM-DD, en een behoefte die meer dan 100 verpakkingen vraagt wordt geweigerd (waarschijnlijk een eenheidsfout in de data). Voorraad met een aankoopdatum in de toekomst telt niet.

**Bevindingen uit de metingen** (eerste meting met 35 recepten, 7 keukens, 63 ingrediënten; volledige tabel in `besparing-meting.md`):
- Het aantal verpakkingen is een slechte maat: combinaties met evenveel verpakkingen kunnen sterk verschillen in verspilling en prijs. Daarom weegt de score in geld (stap 5).
- Met echte AH-prijzen (snapshot 2026-10-05, zonder bonussen) kost de beste week per keuken gemiddeld EUR 21,35 (EUR 3,56 per portie) en de gemiddelde combinatie EUR 25,40. De optimalisatie levert dus gemiddeld 16% op (11 tot 24% per keuken).
- Tegenover HelloFresh (EUR 7,58 per portie zonder bezorging) is de beste week gemiddeld 53% goedkoper, de gemiddelde combinatie 44% en de duurste 35%. Het grootste deel van het verschil komt dus van AH tegenover een maaltijdbox; de optimalisatie komt daar bovenop.
- Goedkope items met lage benutting, zoals melk en yoghurt, mogen de keuze niet domineren; met geldweging doen ze dat niet.
- Welke combinatie het beste is hangt af van de prijzen van dat moment; de uitkomst verandert met elke nieuwe snapshot.

## Risks / Trade-offs

- [Risico] AH's `add-multiple`-linkpatroon is geverifieerd (2026-10-02) maar niet gedocumenteerd door AH → [Mitigatie] AH kan het gedrag wijzigen of blokkeren; de reviewpagina toont daarom altijd ook de boodschappenlijst als afvinklijst (fallback), en we controleren de link elke week vóór verzending.
- [Risico] AH kan de link blokkeren of het concept zelf kopiëren (dunne voorsprong) → [Mitigatie] Publieke-link-aanpak houdt het aanvalsoppervlak klein; snel tractie opbouwen geeft een sterkere positie voor een eventueel gesprek met AH later.
- [Risico] Het uitlezen van ah.nl valt mogelijk onder de gebruiksvoorwaarden van AH → [Mitigatie] Alleen een kleine, wekelijkse handmatige uitlezing van de producten in de pool, geen volledige catalogus en geen omzeiling van bot-bescherming; de gebruiker accepteert dit risico voor de pilot. Alternatief: een betaalde prijsdata-API.
- [Risico] Prijsdata veroudert (AH wijzigt prijzen en bonussen wekelijks) → [Mitigatie] een snapshot ouder dan 7 dagen wordt geweigerd, bonussen zonder einddatum tellen niet, en de wekelijkse verversing staat als taak 3.12.
- [Risico] Geen garantie dat klanten de besparing daadwerkelijk merken, en het effect van de optimalisatie zelf is bij sommige keukens klein (zie data-check) → [Mitigatie] Taak 3.9 meet beste versus gemiddelde combinatie in geld; de pilot meet de ervaren besparing.
- [Risico] Vergelijkende reclame richting HelloFresh moet controleerbaar en actueel zijn → [Mitigatie] Beslissing 11: bron, datum en aannames altijd vermelden; geen introductiekortingen als vergelijking.
- [Risico] Overlap-optimalisatie kan keuzevrijheid beperken ("je krijgt toevallig het recept dat de courgette opmaakt") → [Mitigatie] Receptenpool breed genoeg, en altijd runners-up tonen (stap 6); dit is een bekende klacht bij HelloFresh die we willen vermijden.
- [Risico] Houdbaarheids- en voorraadaannames kunnen fout zijn → [Mitigatie] Altijd als schatting communiceren, nooit als zekerheid; cold-start-checklist en opt-out-correctie blijven beschikbaar.

## Migration Plan

Niet van toepassing — greenfield project, geen bestaand systeem om vanaf te migreren.

## Open Questions

- Of de tokenlink-aanpak (beslissing 9) in de praktijk prettig genoeg aanvoelt op de telefoon; evalueren tijdens de pilot.
- Welke betaalde prijsdata-API (Pepesto, Apify, andere) de wekelijkse handmatige snapshot kan vervangen, en wat die kost.
- Timing van bonussen: een bonusweek loopt maandag tot zondag, terwijl het menu op vrijdag wordt verstuurd. Welke bonusweek telt, en wat als de bonus voor het afrekenen afloopt?
- Multibuy-acties ("2 voor 5,00") passen niet bij een recept dat maar 1 verpakking nodig heeft: alleen meetellen als het algoritme toch 2 nodig heeft?
- AH-bezorgkosten of minimale bestelwaarde: een mandje van EUR 20 kan onder de bezorgdrempel blijven. Uitzoeken wat de typische klant betaalt (afhalen of bezorgen) en hoe we dat eerlijk tonen.
- Naam van de app (werktitel "weekmenu via je eigen supermarkt" blijft voorlopig staan).
