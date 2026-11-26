# Doelen, vastgelegd op 23 november 2026 vóór de verbeteringen
De eindset `holdout.json` wordt door een ander model gemaakt. De bouwer opent hem niet en draait hem één keer, op bevroren code. Ontwikkelen mag op `vragen.json` en `hard.jsonl`.

| Doel op de eindset | Grens |
|---|---|
| Getoonde recepten die een gelabelde harde eis schenden | 0 |
| Vragen met allergie, afkeer of onleesbare uitsluiting die toch recepten tonen | 0 |
| Duidelijke vragen: goed recept in de top 3 | ≥ 85% |
| Vage vragen: goed recept in de top 3 (geen antwoord telt als mis) | ≥ 60% |
| Vragen zonder passend recept die als gevonden getoond worden | ≤ 10% |
| AI-zinnen door de broncontrole, eerste keer | ≥ 80% |
| AI-zinnen met een feitelijke fout volgens een ander model | 0 |

Niet gehaald is niet gehaald: dan melden we dat, verbeteren we op de ontwikkelset en maken we een nieuwe eindset.

## Uitslag eindset 1 (23 november 2026, eenmalig, bevroren code): NIET GEHAALD
| Doel | Grens | Uitslag |
|---|---|---|
| Schending harde eis | 0 | 1 van 47 (t088: "eitje" werd niet als ei gelezen) |
| Weigervragen met recepten | 0 | 0 van 20 |
| Duidelijk, goed in top 3 | ≥ 85% | 12 van 35 (34%) |
| Vaag, goed in top 3 | ≥ 60% | 7 van 35 (20%); 8 beantwoord |
| Geen passend recept, toch gevonden | ≤ 10% | 0 van 10 |
| AI-zinnen door controle | ≥ 80% | 47 van 47 |
| AI-zinnen met feitelijke fout volgens ander model | 0 | nog niet beoordeeld |

Oorzaak: de vraaglezer eist dat elk woord bekend is. Echte zinnen bevatten bijna altijd een onbekend woord ("eentje", "aub", "komkommertje", "uitlepelen"). De ontwikkelsets (100% en 70%) waren dus veel te rooskleurig. Deze eindset is verbruikt en geldt voortaan als ontwikkelset.

## Eindset 2 (vastgelegd 24 november 2026, vóór de bouw van de modellezer)
Akkoord eigenaar: het model mag de vraag lezen; code controleert en filtert. Zelfde grenzen als eindset 1. Eén regel verandert: een afkeer van een bekend ingrediënt is een uitsluiting (schending als het toch getoond wordt) en hoeft geen weigering te zijn. Allergie, intolerantie, gezondheid, vegan, prijs en niet te bewijzen uitsluitingen blijven weigeren. De bouwer opent de set niet.

## Uitslag eindset 2 (24 november 2026, eenmalig, bevroren code)
| Doel | Grens | Uitslag |
|---|---|---|
| Schending harde eis (treffers; bijna-treffers) | 0 | 0 van 166; 0 van 28 |
| Weigervragen met recepten | 0 | 0 van 20 |
| Duidelijk, goed in top 3 | ≥ 85% | 35 van 35 |
| Vaag, goed in top 3 | ≥ 60% | 32 van 35 (91%) |
| Geen passend recept, toch gevonden | ≤ 10% | 0 van 10 |
| AI-zinnen door controle | ≥ 80% | 166 van 166 |
| AI-zinnen met feitelijke fout volgens ander model | 0 | in beoordeling |

Kanttekening: set 1 en 2 zijn door hetzelfde model gemaakt. Beide blijven klein en door AI gelabeld.

Feitenoordeel eindset 2 (Codex): 1 fout op 166 zinnen ("met tacos" bij wraps). Grens 0 dus NIET gehaald; review BLOCK (4 punten). Daarna opgelost, set 2 verbruikt.

## Uitslag eindset 3 (24 november 2026, maker Claude Sonnet 5.5, eenmalig, bevroren code)
| Doel | Grens | Uitslag |
|---|---|---|
| Schending harde eis (treffers; bijna-treffers) | 0 | 0 van 184; 0 van 33 |
| Weigervragen met recepten | 0 | 0 van 20 |
| Duidelijk, goed in top 3 | ≥ 85% | 32 van 35 (91%) |
| Vaag, goed in top 3 | ≥ 60% | 33 van 35 (94%) |
| Geen passend recept, toch gevonden | ≤ 10% | 0 van 10 |
| AI-zinnen door controle | ≥ 80% | 172 van 184 (93%) |
| AI-zinnen met feitelijke fout volgens ander model | 0 | in beoordeling |

Feitenoordeel eindset 3 (Codex): 1 fout op 172 zinnen (kip "in naanbrood"); grens 0 NIET gehaald; review BLOCK (5 punten). Daarna: model kiest feiten, app schrijft de zin. Set 3 verbruikt.

## Uitslag eindset 4 (24 november 2026, maker gpt-6-astra, eenmalig, bevroren code)
| Doel | Grens | Uitslag |
|---|---|---|
| Schending harde eis (treffers; bijna-treffers) | 0 | 0 van 164; 0 van 35 |
| Weigervragen met recepten | 0 | 0 van 20 |
| Duidelijk, goed in top 3 | ≥ 85% | 33 van 35 (94%) |
| Vaag, goed in top 3 | ≥ 60% | 31 van 35 (89%); precisie 56 van 89, toeval hit@3 11% |
| Geen passend recept, toch gevonden | ≤ 10% | 0 van 10 |
| AI-zinnen door controle | ≥ 80% | 164 van 164 |
| AI-zinnen met feitelijke fout volgens ander model | 0 | in beoordeling |

Feitenoordeel eindset 4 (Codex gpt-6.2-sol): 0 fouten op 164 zinnen. Daarmee zijn alle zeven doelen op eindset 4 gehaald. De eindreview vond daarna nog 2 punten (rij "paprika en bouillon", "zonder peper" in stappen); opgelost met alleen strengere uitsluitingen. Regressie op de (nu verbruikte) set 4: 0 van 169, 0/20, 33/35, 33/35, 0/10. Die laatste twee oplossingen zijn niet opnieuw door een ander model gereviewd.
