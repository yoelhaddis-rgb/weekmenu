# Werkwijze (SDLC) — Weekmenu

Elke wijziging loopt via een ticket in Orbit (project **Weekmenu**, team `FBB`). Zo kan de eigenaar erop vertrouwen wat erin komt zonder elke diff te lezen.

## Flow

1. **Ticket**: doel, acceptatiecriteria, "klaar als", één `model:*`-label en een typelabel (Feature, Bug, Chore, …). Wacht het op de eigenaar, dan krijgt het `needs-yoel`.
2. **Branch**: naam uit Orbit (`copy_branch_name`), eigen worktree per ticket, `node_modules` als symlink.
3. **Bouwen**: test-first (rood, dan groen); kritieke regels met een mutatie gecontroleerd. Bouwers committen niet.
4. **Lokaal verifiëren** (zelfde stappen als CI):
   ```bash
   npx tsc --noEmit && npx eslint src scripts && npm test && npm run build
   ```
   Bij iets zichtbaars: zelf een screenshot bekijken.
5. **PR** met het sjabloon; ticket naar *In Review*.
6. **Review** door een ander model dan de bouwer (zie tabel). Blokkerende punten eerst; grotere nits worden een nieuw ticket.
7. **CI groen** op de laatste commit; nooit rood mergen.
. **Live zetten alleen na "ja" van de eigenaar.** Een merge naar `main` deployt niet vanzelf (`vercel.json`: `git.deploymentEnabled.main = false`); elke PR heeft wel een preview-URL. Na akkoord: `vercel deploy --prod` vanaf een schone checkout van `main`, daarna de productie-URL controleren.

Zolang er geen GitHub-remote is (FBB-53), stopt de flow na stap 6 met een lokale commit op de ticketbranch; PR, CI en merge volgen na de eerste push.

## Wie bouwt, wie reviewt

| Ticket | Bouwer | Reviewer |
|---|---|---|
| Klein (tekst, CSS, config) | orchestrator | ander model + CI |
| Inhoud/data | Haiku of orchestrator | orchestrator |
| UI-onderdeel / pagina | Sonnet | Opus |
| Logica, privacy, prijzen, tokens | Sonnet of Opus | Opus (Fable als Opus bouwde) |

Twee keer afgekeurd → één model hoger, met reden in het ticket.

## Definition of done

- [ ] Acceptatiecriteria en "klaar als" van het ticket gehaald
- [ ] Tests eerst rood gezien, nu groen; `tsc`, eslint en `next build` groen
- [ ] Harde regels uit `CLAUDE.md`: geen omzeilen van AH-bescherming, prijzen "ongeveer" met datum, geen gezondheids-/allergieclaims, geen HelloFresh-vergelijking in de app, geen persoonsgegevens in de repo
- [ ] Toegankelijk: echte labels, zichtbare focus, 44 px knoppen, werkt zonder muis en zonder JavaScript waar de pagina dat belooft
- [ ] Review door een ander model; bevindingen verwerkt
- [ ] Rij in `docs/model-log.md`
