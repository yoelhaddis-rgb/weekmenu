# Modellogboek

Eén regel per afgerond ticket. Elke ~10 tickets vergelijken: eerst juistheid, reviewkwaliteit en betrouwbaarheid, dan kosten. Onbekende waarden leeg laten.

| Ticket | Type | Bouwer | Escalaties | Review eerste keer goed | Notitie |
|---|---|---|---|---|---|
| FBB-54 | Chore | Claude Opus 5.5 (orchestrator) | — | ja (Sonnet: APPROVE) | Reviewer Claude Sonnet 5.5; nit Node-versie verwerkt; CI groen (PR #1) |
| FBB-55 | Feature | Claude Sonnet 5.5 (subagent) | — | nee (Opus: keukenpad viel terug naar 3) | Reviewer Claude Opus 5.5; 1 retry, daarna APPROVE; mutatie gaf 24 rode tests; CI groen (PR #2, merge door Codex) |
| FBB-56 | Feature | Claude Opus 5.5 (orchestrator) | — | ja (Sonnet: alleen nits) | Reviewer Claude Sonnet 5.5; meldingstijl aangepast; vraag later AVG-veilig gemaakt in FBB-61; CI groen (PR #3) |
| FBB-64 | Bug | Claude Opus 5.5 (orchestrator) | — | n.v.t. (CI + productiecontrole) | Vercel framework "Other" → vercel.json; productie 404 → 200; CI groen (PR #4) |
| FBB-61 | Feature (privacy) | Claude Sonnet 5.5 (subagent) | — | nee (Opus security: AVG-allergievraag, rate limit) | Reviewer Claude Opus 5.5; 1 retry (onderbroken door Claude-limiet, hervat), daarna SECURE; rooktest productie; CI groen (PR #5) |
| FBB-57 | Feature | Codex gpt-6.1-sol (reasoning high), fixes Claude Sonnet 5.5 | bouwer gewisseld door Codex-limiet | nee (Opus: vlees via wisselroute) | Reviewer Claude Opus 5.5; 1 retry, daarna APPROVE; mutatie gevangen; CI groen (PR #6) |
| FBB-73 | Verbetering (prijslogica) | Claude Opus 5.5 (orchestrator, effort medium) | 2x afgewezen → escalatie naar Fable niet mogelijk (geen tegoed, HTTP 429); review-effort Codex high → xhigh | nee (Codex: 4x BLOCK, daarna APPROVE) | Reviewer Codex gpt-6.2-sol via codex-cli; 4 rondes, elke bevinding test-first + mutatie; differentiële test 15,6 mln vergelijkingen vs main zonder regressie; dry-run 30 AH-regels (15 nov) gelijk aan main; bestaande risico's naar FBB-94; CI groen (PR #16) |
| FBB-94 | Bug (prijslogica) | Claude Opus 5.5 (orchestrator, effort medium) | — (Fable geen tegoed; reviewer Codex) | nee (Codex: 1x BLOCK, 3 nieuwe regressies door bredere herkenning) | Reviewer Codex gpt-6.2-sol xhigh via codex-cli; daarna APPROVE; test-first + mutaties; differentieel 3,9 mln vergelijkingen vs main zonder regressie; dry-run 30 AH-regels gelijk; restpunt hele eurobedragen → vervolgticket; CI groen (PR #17) |
| FBB-70 | Feature (bonusparser) | Claude (eerdere sessie) → Claude Sonnet 5.5 (subagent) → Claude Opus 5.5 (subagent, na 2x afwijzing) | escalatie Sonnet → Opus; Fable geen tegoed | nee (Codex: 7x BLOCK) | Reviewer Codex gpt-6.2-sol xhigh via codex-cli; standaard-weigeren + whitelist; afgesteld op echte ah.nl/bonus-tekst 16-22 nov (fixture, 0 zeker / 6 twijfel, Heinz €0,99); besluit eigenaar 21 nov: laatste ronde alleen automatisch-schrijvende fouten blokkerend; rest → FBB-111; CI groen (PR #18) |
