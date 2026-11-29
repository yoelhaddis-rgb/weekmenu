# Besparing gemeten met echte AH-prijzen (taak 3.9)

Gemeten met `data/producten.json` (AH-snapshot van 2026-10-05, gecorrigeerd na een reviewronde, zonder bonussen) en de eerste 35 recepten in `data/recepten.json` (de pool is later uitgebreid naar 56, zie onderaan). Per keuken zijn alle 10 combinaties van 3 uit 5 recepten doorgerekend met hetzelfde algoritme als in de app (`planBasket`), zonder voorraad en zonder geschiedenis. Alle bedragen zijn voor 2 personen en 3 recepten, dus 6 porties, exclusief AH-bezorging. Een onafhankelijke reviewer rekende dit na met een eigen script en kwam op dezelfde getallen uit.

| Keuken | Beste week | Per portie | Gemiddelde combinatie | Winst beste t.o.v. gemiddeld | Beste week t.o.v. HelloFresh |
|---|---|---|---|---|---|
| Aziatisch | EUR 23,84 | EUR 3,97 | EUR 29,10 | 18% | 48% goedkoper |
| Grieks | EUR 20,92 | EUR 3,49 | EUR 25,31 | 17% | 54% goedkoper |
| Indiaas | EUR 24,68 | EUR 4,11 | EUR 28,69 | 14% | 46% goedkoper |
| Italiaans | EUR 16,65 | EUR 2,77 | EUR 20,09 | 17% | 63% goedkoper |
| Mexicaans | EUR 17,10 | EUR 2,85 | EUR 22,41 | 24% | 62% goedkoper |
| Nederlands | EUR 23,24 | EUR 3,87 | EUR 26,14 | 11% | 49% goedkoper |
| Turks | EUR 23,01 | EUR 3,84 | EUR 26,08 | 12% | 49% goedkoper |
| **Gemiddeld** | **EUR 21,35** | **EUR 3,56** | **EUR 25,40** | **16%** | **53% goedkoper** |

HelloFresh-referentie: EUR 7,58 per portie zonder bezorging (2 personen, 3 maaltijden, gecontroleerd op 2026-09-29, één meetpunt).

## Wat dit zegt
- **Het grootste deel van de besparing komt van AH tegenover een maaltijdbox**, niet van de optimalisatie. Gemiddeld over de keukens is de beste week 53% goedkoper dan HelloFresh, de gemiddelde combinatie 44% en de duurste combinatie 35%.
- **De optimalisatie levert daar bovenop gemiddeld 16% op** (11 tot 24% per keuken, ongeveer EUR 4 per week) ten opzichte van een willekeurige combinatie uit dezelfde keuken. Dat is een duidelijk effect, maar het verklaart niet het grootste deel van het prijsverschil met HelloFresh.
- De beste combinatie is gekozen op score (mandjekosten plus verspilde waarde van verse ingrediënten), niet puur op laagste prijs. Welke combinatie het beste is hangt af van de prijzen van dat moment.
- Na de reviewcorrecties zakte de gemiddelde besparing tegenover HelloFresh van 55% naar 53%: de Nederlandse week werd duurder doordat verse boerenkool in zakken van 150 g wordt verkocht (3 zakken voor één recept), en de Indiase week doordat een curry**pasta** niet langer als currypoeder meetelt.

## Beperkingen
- Het zijn onze eigen recepten, met eigen hoeveelheden. Portiegrootte en kwaliteit zijn niet met HelloFresh vergeleken; "goedkoper per portie" gaat uit van gelijke porties.
- Elke week is gemeten zonder voorraad: alle staples (olie, rijst, specerijen) zijn als hele verpakking meegeteld. Vanaf week 2 worden de bedragen lager doordat voorraad wordt hergebruikt; dat is hier niet gemeten, en het overschat dus de kosten van een gemiddelde week.
- Zout, peper, water en dergelijke ontbreken in de recepten, wat de kosten juist onderschat. Een deel van de verpakkingsmaten is aangenomen (zie `aannames` in `data/producten.json`).
- De verspilde waarde van verse ingrediënten zit in de score, maar niet in het getoonde bedrag.
- Bonusprijzen zijn niet meegenomen (einddatum onbekend); zonder bonussen is het effect klein, de eerdere meting met bonussen gaf gemiddeld EUR 20,49 in plaats van EUR 20,36.
- AH-bezorgkosten en minimale bestelwaarde zijn niet meegerekend. Veel mandjes liggen rond EUR 20 en kunnen onder een bezorgdrempel zitten.
- De HelloFresh-referentie is één meetpunt, en de prijzen komen uit een handmatige snapshot; een week later kunnen ze afwijken.

## Effect van het voorraadmodel en de cold-start-checklist (4 weken achter elkaar)

Gemeten met de hele keten op de echte data (`src/lib/weekly/flow.test.ts`): vier opeenvolgende vrijdagen vanaf 2026-10-09, elke week een menu met het algoritme zoals het sinds 2026-10-07 werkt (hoogstens 2 keukens, variatie als voorkeur; de eerdere versie met verplichte keukenrotatie gaf EUR 86,09 / 78,33 / 57,19), met de prijssnapshot telkens als vers aangenomen. Het gekozen mandje telt als aankoop (`confirmMenu`).

| Scenario | Week 1 | Week 2 | Week 3 | Week 4 | Totaal |
|---|---|---|---|---|---|
| Elke week alles opnieuw kopen (geen voorraad) | EUR 16,65 | EUR 17,27 | EUR 21,19 | EUR 23,84 | EUR 78,95 |
| Met voorraadmodel | EUR 16,65 | EUR 12,89 | EUR 18,20 | EUR 20,19 | EUR 67,93 |
| Met voorraadmodel en cold-start-checklist | EUR 11,90 | EUR 9,32 | EUR 15,73 | EUR 15,32 | EUR 52,27 |

- Het voorraadmodel bespaart in dit voorbeeld 14% over 4 weken doordat restanten van staples worden hergebruikt, ook over keukens heen (rijst, pasta, blik).
- De checklist maakt de eerste week EUR 4,75 goedkoper (29%), omdat een klant die olie, rijst en specerijen al heeft die niet opnieuw koopt. Dat telt alleen als de aanname klopt: de checklist gaat uit van een hele grootste verpakking, en een fout antwoord corrigeert de klant in de reviewstap.
- Dit is één simulatie met één klant, geen gemiddelde over veel klanten; de keukens zijn die waarop het algoritme in die weken uitkwam. Het bevestigt wel dat de voorraadlogica meetbaar werkt.

## Eén keuken per week of vrij mixen (2026-10-07)

Alle 6545 combinaties van 3 uit de eerste 35 recepten, zonder voorraad, met de snapshot van 2026-10-05 (mandjekosten voor 6 porties):

| Soort menu | Aantal | Gemiddelde kosten | Beste score |
|---|---|---|---|
| 1 keuken | 70 | EUR 25,40 | EUR 17,11 |
| 2 keukens | 2100 | EUR 29,89 | EUR 17,46 (+2%) |
| 3 keukens | 4375 | EUR 32,96 | EUR 19,45 (+14%) |

- Het beste menu overall is een pasta-week (1 keuken), maar het beste menu met 2 keukens zit er maar 2% boven. Gedeelde rijst en feta lopen over keukens heen.
- Willekeurig mixen is duur (gemiddeld 18 tot 30% meer) doordat verse ingrediënten half overblijven; de besparing zit in een gestuurde keuze, niet in de keukennaam.
- De 4-wekenbedragen komen uit eenmalige simulatiescripts (niet vastgelegd in een test, die zou breken bij elke nieuwe prijssnapshot). De scores zijn mandjekosten plus verspilde waarde van verse producten, niet alleen kosten.
- Over 4 weken met voorraad: verplichte keukenrotatie EUR 78,33, zachte voorkeur EUR 67,93, volledig vrije greedy-keuze EUR 67,46 (met in week 1 drie pasta-gerechten, dus weinig variatie). Eén simulatie, dus indicatief.

## Na uitbreiding naar 56 recepten (2026-10-30)

21 recepten erbij (3 per keuken), alleen met ingrediënten uit de bestaande snapshot van 2026-10-05; 29 van de 56 recepten zijn vegetarisch. Alle 27720 combinaties van 3 uit 56, zonder voorraad (mandjekosten voor 6 porties):

| Soort menu | Aantal | Gemiddelde kosten | Beste score |
|---|---|---|---|
| 1 keuken | 392 | EUR 25,35 | EUR 16,35 |
| 2 keukens | 9408 | EUR 29,74 | EUR 17,46 (+6,8%) |
| 3 keukens | 17920 | EUR 32,88 | EUR 19,45 (+19%) |

- Zelfde richting als met 35 recepten: twee keukens kosten weinig extra (+6,8% op de beste score, was +2%), drie keukens veel (+19%); willekeurig mixen blijft duur (gemiddeld EUR 29,74 en EUR 32,88 tegenover EUR 25,35). Het voordeel van twee keukens is met meer recepten dus kleiner geworden, omdat er nu ook meer goede menu's uit één keuken zijn; de vrijheid blijft goedkoop.
- Gecorrigeerd na de review: rundbouillon is uit de catalogus gehaald (stond als goedkoopste keuze bij drie vegetarische recepten) en een paar hoeveelheden zijn aangepast (o.a. bloemkoolsaus, broccoli, linzen). Een eerdere meting liet door de bouillonfout een te gunstig beeld voor twee keukens zien (-0,6%).
- Beste menu uit één keuken, per keuken: Mexicaans EUR 15,48, Italiaans 16,53, Nederlands 17,49, Turks 18,10, Grieks 20,58, Indiaas 23,29, Aziatisch 23,60 (Nederlands verbeterde van EUR 23,24 naar 17,49 door de vegetarische recepten erbij).
- Simulatie met het algoritme (voorraadmodel aan, geen checklist): 4 weken EUR 61,57 (met 35 recepten EUR 67,93), 12 weken EUR 181,05 (gemiddeld EUR 15,09 per week). In 12 weken kwam geen enkele keuken terug uit het vorige menu.
- Een menu kiezen duurt maximaal ongeveer 0,25 seconde.
- Eenmalige meting op de snapshot van 2026-10-05 en de eerdere voorraadaannames; geen test legt de bedragen vast, want die zouden breken bij elke nieuwe snapshot.
