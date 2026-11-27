# Weekmenu

**Kies een paar gerechten; Weekmenu zoekt het Albert Heijn-mandje waarin de hele verpakkingen zo goed mogelijk opgaan, en één link vult je mandje. Of vraag gewoon: “ik heb courgette, wil vegetarisch, maximaal 25 minuten”.**

> **In het kort (EN).** A full-stack Next.js app that plans meals around whole supermarket packages, plus a RAG recipe assistant where an LLM reads the question and picks facts while deterministic code enforces every hard constraint. Built test-first (1,400+ tests, mutation-checked), evaluated on four secret holdout sets written by other models, and reviewed by a second model at every step.

![Voorpagina van Weekmenu](docs/screenshots/home.jpg)

## In cijfers

| | |
|---|---|
| **0 van 164** | getoonde recepten die een eis breken, op een geheime eindset van 100 nieuwe vragen |
| **0 van 20** | vragen die de app hoort te weigeren (allergie, intolerantie, vegan, gezondheid, prijs) die toch een recept kregen |
| **94% / 89%** | duidelijke / vage vragen met een goed recept in de top 3 (vooraf gestelde grens: 85% / 60%) |
| **0 van 164** | feitelijke fouten in de AI-uitleg, beoordeeld door een ander model |
| **1400+** | tests, test-first geschreven; kritieke regels gecontroleerd met mutaties |
| **100** | Lighthouse-score voor toegankelijkheid op alle demopagina's |

## Het probleem

Een maaltijdbox is duur. Zelf boodschappen doen levert halve pakken op die je weggooit: drie recepten, drie losse bekers room. Weekmenu rekent uit welke recepten samen hele verpakkingen opmaken, tegen echte Albert Heijn-prijzen, en zet de boodschappen met één link in je eigen AH-mandje. Je betaalt gewoon bij de supermarkt.

Twee regels gaan voor alles. **Prijzen zijn eerlijk**: altijd “ongeveer”, met datum, en een te oude prijs krijgt een waarschuwing. **De app belooft niets wat de data niet kan bewijzen**: geen “allergeenvrij”, geen gezondheidsclaims, en liever “dat weet ik niet” dan een gok.

## Wat ik bouwde

**1. Een rekenkern voor het voordeligste mandje** (`src/lib/algorithm/`)
Kiest per ingrediënt de goedkoopste combinatie van hele verpakkingen, telt mee wat over is en hoe lang dat goed blijft, en zoekt uit 56 recepten een voordelige week met hoogstens twee keukens en wat afwisseling. Ongeveer 0,25 seconde.

**2. Een receptadvies met AI (RAG)** (`src/lib/advies/`)

```mermaid
flowchart LR
  V[Vraag] --> L{Vaste lezer<br/>begrijpt alles?}
  L -- ja --> F
  L -- nee --> M[Taalmodel zet zin<br/>om naar velden]
  M --> C[Code controleert velden,<br/>leest ontkenningen en tijd na,<br/>kiest strengste lezing]
  C --> F[Harde filters:<br/>dieet, uitsluitingen, tijd]
  F --> Z[Zoeken: kandidaten of BM25<br/>met zoekzinnen per recept]
  Z --> K[Model kiest feiten<br/>per gerecht]
  K --> A[App schrijft uitleg<br/>en link uit het recept]
```

- **Het model leest en kiest, code beslist.** Het taalmodel zet een vrije zin om naar vaste velden. Code accepteert alleen bekende waarden, controleert letterlijke ontkenningen (“zonder ui”), dieetwoorden en tijden zelf, en kiest bij twijfel de strengste lezing.
- **Geen verzonnen feiten.** Het model kiest welke feiten van een recept het noemt; de app schrijft de zin en maakt de link. Vrije AI-tekst bevatte in eerdere meetrondes telkens één verzonnen feit; deze opzet maakt dat onmogelijk.
- **Veilig weigeren.** Allergie, intolerantie en lichamelijke reacties worden door vaste code geweigerd, ook als het model het mist. Vragen over gezondheid, vegan of prijs weigert de app wanneer hij ze herkent.
- **Werkt zonder model.** Valt het model uit, dan leest een vaste lezer de vraag en krijgt de bezoeker vaste uitleg. Zo draait de live site.

**3. Een eerlijke evaluatie** (`evals/advies/`)
Zeven doelen vooraf vastgelegd. Vier geheime eindsets van 100 vragen, gemaakt door andere modellen (Codex en GPT van OpenAI, Claude Sonnet), elk één keer gedraaid op bevroren code. Drie keer werd de lat niet gehaald; elke keer veranderde het ontwerp, niet de lat. De vierde set haalde alle zeven doelen. Daarnaast een vergelijking tussen zoeken op woorden (BM25) en op betekenis (embeddings): hit@3, recall@5. Alles staat in [`docs/receptadvies.md`](docs/receptadvies.md).

![Receptadvies](docs/screenshots/advies.jpg)

**4. Een product dat je echt kunt gebruiken**
Kies zelf of laat je verrassen, voor 1 tot 6 personen, met vegetarisch/pescotarisch en “lust ik niet”. Een mandje als kassabon met wat je meer betaalt dan de voordeligste mix en wat er overblijft. Prijscontrole en bonusimport met een mens die elke wijziging goedkeurt. Werkt op een telefoon, in licht en donker, en ook zonder JavaScript.

![Mandje als kassabon](docs/screenshots/mandje.jpg)

## Hoe ik werkte

Ik bouwde dit met AI-agents (Claude en Codex) als team. Ik bepaalde het doel, de regels en de grenzen; de agents schreven code en reviewden elkaar.

- **Elke wijziging via een ticket**, een eigen branch, een pull request en automatische controles (CI). Werkwijze en modelkeuze per ticket: [`docs/sdlc.md`](docs/sdlc.md), [`docs/model-log.md`](docs/model-log.md).
- **Test-first**: eerst een falende test, dan de oplossing. Kritieke regels expres stukgemaakt (mutatietests) om te zien of een test het merkt.
- **Een ander model als reviewer** bij elk ticket. Die blokkeerde vaak, en terecht: zo werd bijvoorbeeld gevonden dat “ei-vrij” als “met ei” werd gelezen. Kleine fixes na de laatste review staan als zodanig in het modellogboek.
- **Harde grenzen**: de bescherming van ah.nl wordt nooit omzeild (prijzen worden met de hand gecontroleerd), geen persoonsgegevens in de code, AI alleen lokaal tot er een eigen sleutel en budget is.

## Techniek

TypeScript · Next.js 15 (App Router, server components) · React 19 · Tailwind CSS 4 · Vitest · GSAP · Vercel · Claude Haiku en Sonnet (lokaal via de Claude Code-CLI) · BM25 en embeddings (Voyage) voor de vergelijking · GitHub Actions

## Eerlijk over de grenzen

- Een pilot met 56 recepten en alleen Albert Heijn. Prijzen zijn een handmatige momentopname.
- De AI draait alleen lokaal. Online beantwoordt het receptadvies alleen vragen die de vaste regels begrijpen.
- De evaluatievragen en labels zijn door AI-modellen gemaakt, niet door echte gebruikers.

## Zelf proberen

```bash
npm install
npm run dev                                     # http://localhost:3000
WEEKMENU_ADVIES_MODEL=claude-cli npm run dev    # met AI, als de Claude Code-CLI is ingelogd
npm test                                        # alle tests
npm run advies:eval                             # evaluatie van het receptadvies, zonder model
```

Draaien, online zetten en prijzen verversen: [`docs/ontwikkelaars.md`](docs/ontwikkelaars.md).

## Waar wat staat

| Map | Inhoud |
|---|---|
| `src/lib/algorithm/` | rekenkern: verpakkingen, mandje, voorraad, weekkeuze |
| `src/lib/advies/` | receptadvies: lezers, filters, zoeken, uitleg, modeltoegang |
| `evals/advies/` | evaluatiesets, uitslagen en vooraf vastgelegde doelen |
| `src/app/` | pagina's (Next.js) |
| `data/` | 56 recepten, 63 ingrediënten, 139 AH-producten met prijssnapshot |
| `docs/` | werkwijze, modellogboek, evaluatieverslag, leerkaart |
