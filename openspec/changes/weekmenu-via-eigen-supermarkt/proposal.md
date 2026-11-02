## Why

Mensen die nu voor HelloFresh betalen, betalen vooral voor het gemak — niet per se voor de precies afgewogen porties. Uit concurrentieonderzoek (SlimMandje, WeekKok, Menutos en HelloFresh zelf, september 2026) blijkt dat, voor zover wij konden nagaan, niemand een wekelijks menu aanbiedt dat specifiek gekozen is om AH-verpakkingen volledig te benutten, gecombineerd met een one-tap manier om dat mandje ook daadwerkelijk gevuld te krijgen. HelloFresh vergelijkt zichzelf bovendien nergens met "gewoon boodschappen doen" — vermoedelijk omdat ze die vergelijking zouden verliezen (onafhankelijke blogs, bijvoorbeeld cynthia.nl en maaltijdbox-vergelijken.nl, rekenen op 1,5-3x hogere kosten per portie; geraadpleegd september 2026). Dat is de opening: hetzelfde gemak, aantoonbaar goedkoper, via de supermarkt die de klant al vertrouwt.

## What Changes

- Nieuw product: een wekelijkse (vrijdag) weekmenu-app die 3 recepten voor 2 personen kiest op basis van ingrediënt-overlap en Albert Heijn-verpakkingsgroottes, zodat er per verpakking weinig tot niets overblijft.
- Nieuw: automatische AH-mandje-vulling via een publieke deep link (geen account-toegang, geen wachtwoorden — de klant rekent zelf af in de eigen AH-app, net als concurrent SlimMandje).
- Nieuw: kort, opt-out review-moment vlak voordat het mandje gevuld wordt (ingrediënt-substituties en "heb je dit waarschijnlijk al"-aannames), zodat de klant alleen hoeft in te grijpen bij uitzonderingen — niet standaard alles hoeft te bevestigen.
- Pilotscope is bewust klein gehouden: alleen Albert Heijn (geen Jumbo of Plus), een handmatig gecureerde receptenpool (56 recepten in 7 keukens, begonnen met 35), gratis pilot met een los willingness-to-pay-signaal. Video-import vanuit social media, user-submitted recepten en affiliate-marketing zijn expliciet uitgesteld naar een latere groeifase.

## Capabilities

### New Capabilities
- `weekmenu-optimalisatie`: het algoritme dat wekelijks 3 recepten kiest op basis van ingrediënt-overlap, verpakkingsgrootte-bewustzijn, houdbaarheid (bederfelijk vs. houdbaar), hoogstens 2 keukens per week met variatie als voorkeur en vrij wisselen van recepten, prijsgewogen selectie met alternatieven, en merk/productflexibiliteit met voorkeur voor producten die die week in de bonus zijn.
- `ah-mandje-vulling`: de technische integratie die het AH-mandje van de klant vult via een deep link, inclusief het onderliggende mechanisme om actuele prijzen, verpakkingsgroottes en bonussen op te halen voor de producten in de receptenpool, en een terugval als de link of een product niet werkt.
- `vrijdag-flow`: de wekelijkse, mobielvriendelijke flow voor de klant — opt-in, melding met menu en eerlijk berekende besparing, een reviewpagina via een tokenlink (substituties en pantry-aannames, met cold-start-checklist), en de tik die het AH-mandje opent.

### Modified Capabilities
(geen — dit is de eerste change in dit project, er bestaan nog geen specs)

## Impact

- Nieuwe Next.js/Supabase-applicatie (nog te bouwen; deze repo bevat nu projectnotities, de receptendata in `data/` en de OpenSpec-artefacten).
- Externe afhankelijkheid: Albert Heijn's publieke `mijnlijst/add-multiple`-linkpatroon. Niet-officieel en niet gedocumenteerd door AH, maar op 2026-10-02 door de gebruiker geverifieerd op een telefoon, ingelogd in de AH-app (zie `fase0-verificatie.md`). Het gedrag kan veranderen, daarom een fallback en een wekelijkse controle (design.md).
- Recepten- en productdata: voor de pilot handmatig gecureerd, met een wekelijkse handmatige snapshot van AH-prijzen, verpakkingen en bonussen voor de kandidaatproducten van alle ingrediënten in de pool (nu 63 generieke ingrediënten); automatisering volgt later, want ah.nl weigert gewone servercalls.
- Vergelijkende uitingen richting HelloFresh moeten controleerbaar en actueel zijn (bron, datum, aannames), zie design.md.
- Geen bestaande code, gebruikers of data die geraakt worden — dit is een greenfield start.
