# Receptadvies (FBB-74): opzet en evaluatie

Een bezoeker typt één zin ("ik heb courgette, wil vegetarisch, maximaal 25 minuten"). De app geeft hoogstens drie gerechten uit de eigen catalogus van 56 recepten, met per gerecht waarom het past en een link naar het recept. Of eerlijk: "geen gerecht past", "dit begrijp ik niet zeker genoeg" of "hier kan ik niet op zoeken".

## Hoe het werkt
| Stap | Bestand | Wie beslist | Wat er gebeurt |
|---|---|---|---|
| 1. Vaste lezer | `src/lib/advies/vraag.ts` | code | Leest eenvoudige vragen helemaal zelf (ingrediënten, ontkenningen, dieet, keuken, tijd). Allergie, intolerantie, lichamelijke reacties, vegan, gezondheid en prijs: altijd weigeren. |
| 2. Modellezer | `lezer.ts` | model, gecontroleerd door code | Alleen als de vaste lezer twijfelt: Claude Haiku zet de zin om naar velden (wel, niet, dieet, tijd, keuken, sfeer, kandidaten). Code accepteert alleen bekende waarden, leest letterlijke ontkenningen, dieetwoorden en tijden zelf na en kiest altijd de strengste lezing. Bij twijfel: doorvragen. |
| 3. Zoeken | `zoek.ts` | code | Harde filters op de receptdata. Daarna de volgorde: kandidaten van het model (bij sfeer), anders BM25 over de recepttekst plus zoekzinnen per recept (`data/zoekwoorden.json`, document-uitbreiding). Niets gevonden: gerechten die precies één wens missen, met die wens erbij. |
| 4. Uitleg | `uitleg.ts` | model kiest, app schrijft | Het model kiest per gerecht welke feiten tellen (ingrediënten uit het recept, keuken, dieet, tijd). De app maakt daar de zin van. Een vrije zin van het model wordt genegeerd. De app maakt ook de link. |
| 5. Toegang | `model.ts` | | De bestaande lokale Claude Code-login, zonder tools, zonder API-sleutel en zonder omgevingsgeheimen. Alleen met `NODE_ENV=development` en `WEEKMENU_ADVIES_MODEL=claude-cli`. Op Vercel en in productie staat AI uit: dan werkt alleen de vaste lezer. |

Prijs-, bonus- en mandjecode is niet gewijzigd. Het advies toont geen prijzen.

## Evaluatie
Doelen en uitslagen staan in `evals/advies/DOELEN.md`; die doelen zijn vastgelegd vóór de verbeteringen. Elke eindset is gemaakt door een ander model dan de bouwer, bleef dicht tot de code bevroren was (vingerafdruk in `*.sha256`) en is één keer gedraaid. Haalde een set een doel niet, dan werd hij ontwikkelset en kwam er een nieuwe.

| Doel | Grens | Set 1 | Set 2 | Set 3 | Set 4 |
|---|---|---|---|---|---|
| Maker | | Codex | Codex | Claude Sonnet | gpt-6-astra |
| Schending harde eis | 0 | 1 | 0 | 0 | **0 van 164** |
| Weigervragen met recepten | 0 | 0 | 0 | 0 | **0 van 20** |
| Duidelijk: goed recept in top 3 | ≥ 85% | 34% | 100% | 91% | **94%** |
| Vaag: goed recept in top 3 | ≥ 60% | 20% | 91% | 94% | **89%** |
| Geen passend recept, toch gevonden | ≤ 10% | 0 | 0 | 0 | **0 van 10** |
| AI-uitleg door de controle | ≥ 80% | 100% | 100% | 93% | **100%** |
| AI-uitleg met feitelijke fout (oordeel ander model) | 0 | niet beoordeeld | 1 | 1 | **0 van 164** |

Wat er per set veranderde:
- **Set 1:** de vaste lezer weigerde elke zin met één onbekend woord. Veilig, maar 34% en 20%. Toen mocht het model de vraag lezen (akkoord eigenaar).
- **Set 2 en 3:** elk één feitelijke fout in vrije AI-zinnen ("met tacos" bij wraps, kip "in naanbrood"). Toen kreeg het model alleen nog feiten te kiezen; de app schrijft de zin.
- **Set 4:** alle zeven doelen gehaald. Daarna nog twee strengere uitsluitingen uit de review, alleen op de verbruikte set gecontroleerd.

Ter vergelijking: willekeurig drie recepten kiezen raakt bij de vage vragen van set 4 ongeveer 11%.

### Woorden of betekenis (FBB-75, cache, geen nieuwe API-aanroep)
| Zoekmethode, filters gegeven (23 lastige vragen) | hit@3 | hit@5 | recall@5 |
|---|---|---|---|
| BM25 | 12/23 | 15/23 | 0,37 |
| Embeddings (voyage-3.5-lite) | 16/23 | 19/23 | 0,44 |
| Hybride | 16/23 | 18/23 | 0,46 |

Embeddings zitten niet in de app: ze vragen per zoekvraag een API-aanroep en een sleutel. De modellezer met kandidaten haalde zonder die sleutel hogere scores op de eindsets.

### Kosten en wachttijd (set 4, lijstprijs via abonnement)
Lezen: mediaan 4,6 s, $0,11 voor 100 vragen (32 zonder model). Uitleg: mediaan 4,7 s, $0,04 voor 64 aanroepen.

## Wat dit zegt, en wat niet
- Elke set heeft 100 vragen, gemaakt en gelabeld door AI-modellen. Geen echte gebruikers, geen menselijke labels.
- De model-AI draait alleen lokaal. De live site gebruikt alleen de vaste lezer, die vage vragen bijna nooit beantwoordt.
- Bij vage vragen past ongeveer twee derde van de getoonde suggesties; een derde kan beter.
- Niet gemeten: of mensen de AI-uitleg prettiger vinden dan de vaste uitleg.
- Zoekzinnen per recept zijn door een model geschreven en worden alleen gebruikt om te zoeken, nooit getoond.

## Lokaal tonen en meten
```bash
WEEKMENU_ADVIES_MODEL=claude-cli npm run dev                      # /demo/advies met AI
npm run advies:eval                                                # ontwikkelset, zonder model
npm run advies:holdout -- --set holdout4 --model claude-cli --out x.json   # een eindset opnieuw (die is nu verbruikt)
npm run advies:hard                                                # BM25 tegen embeddings
```

## Privacy
De vraag staat in het webadres en kan in serverlogs staan; de pagina meldt dat. Met AI aan gaat de vraag lokaal naar Claude; ook dat staat op de pagina.

## Review
Codex (gpt-6.2-sol) was de vaste tweede reviewer. Alle rondes gaven eerst BLOCK; elk punt is test-first opgelost en met mutaties gecontroleerd. Bewuste ontwerpkeuze: "net niet"-gerechten mogen de tijd, keuken of een gewenst ingrediënt missen, met de reden erbij, maar nooit het dieet of een uitsluiting.
