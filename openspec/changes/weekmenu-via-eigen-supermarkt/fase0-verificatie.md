# Fase 0 — verificatie (2026-10-02)

## 1. AH-mandjelink
- Gebouwde link: `https://www.ah.nl/mijnlijst/add-multiple?p=395948:2&p=235203:1`.
- Browsersessie zonder login: laadt de pagina "Je winkelmandje" (HTTP 200), accepteert meerdere `p=<id>:<aantal>`-parameters.
- Door de gebruiker bevestigd op de eigen telefoon, ingelogd in de AH-app: 2x AH Spinazie kleinverpakking (395948) en 1x AH Biologisch Spinazie (235203) in het mandje.
- Niet gedocumenteerd door AH; gedrag kan veranderen. Daarom een wekelijkse linkcontrole en een afvinklijst als fallback (design.md, risico's).

## 2. Prijsvoorbeeld Italiaanse week (2 personen, 3 recepten)
Recepten: Pasta alla Norma, tomaat-mozzarellapasta, tomatenrisotto. Prijzen van ah.nl, gecontroleerd op 2026-10-02, hele verpakkingen, zonder bonus (spaghetti was die dag in de bonus voor EUR 0,52).

| Product | Verpakking | Prijs (EUR) |
|---|---|---|
| AH Tomaten | 500 g | 1,79 |
| AH Knoflook | 2 stuks | 1,39 |
| AH Basilicum | 22 g | 1,29 |
| AH Olijfolie mild | 250 ml | 2,99 |
| AH Italiaanse grana padano 32+ flakes | 80 g | 2,99 |
| AH Spaghetti | 500 g | 0,69 |
| AH Aubergine (2 stuks) | per stuk 1,05 | 2,10 |
| AH Mozzarella | 200 g | 0,87 |
| Lassie Risotto rijst | 400 g | 2,39 |
| **Totaal** | | **16,50** |

Per portie: EUR 16,50 / 6 = EUR 2,75.

## 3. Vergelijking met HelloFresh
- HelloFresh 2 personen, 3 maaltijden (gecontroleerd 2026-09-29): EUR 45,50 per box = EUR 7,58 per portie zonder bezorging; EUR 51,49 incl. bezorging van EUR 5,99 = EUR 8,58 per portie.
- Eerlijke vergelijking: beide zonder bezorging, EUR 2,75 tegenover EUR 7,58 per portie, ruim 60% goedkoper op deze week.

## 4. Beperkingen
- Alleen kernproducten: ui, zout, bouillon en dergelijke ontbreken in het bedrag.
- Het is de beste van 7 voorbeeldweken (Italiaans heeft hoge benutting), geen gemiddelde.
- AH-bezorgkosten of minimale bestelwaarde zijn niet meegerekend.
- Dit toetst "AH tegenover HelloFresh", niet de eigenlijke claim "geoptimaliseerde combinatie tegenover een niet-geoptimaliseerde combinatie van dezelfde recepten". Die test staat als taak 3.9.
