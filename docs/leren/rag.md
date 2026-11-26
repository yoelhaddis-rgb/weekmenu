# Leerkaart: RAG in Weekmenu
- **RAG**: eerst zoeken in eigen gegevens, dan een model laten schrijven op basis van wat gevonden is.
- **Retrieval**: het zoekdeel. Wij: harde filters, daarna kandidaten van het model of BM25 (scoren op woorden; zeldzame woorden tellen zwaarder).
- **Document-uitbreiding**: per recept vooraf zoekzinnen laten schrijven ("iets warms voor een koude avond"), zodat woordzoeken ook vage vragen vindt. Kost niets tijdens gebruik.
- **Embedding**: tekst als rij getallen, om op betekenis te zoeken. Vergeleken, niet ingebouwd: vraagt een sleutel per zoekvraag.
- **Gestructureerde uitvoer**: het model vult velden in (wel, niet, tijd) in plaats van vrije tekst. Code kan velden controleren, vrije tekst niet.
- **Grounding**: elke bewering is terug te voeren op een bron. Bij ons schrijft de app de zin uit feiten die het model koos.
- **Hallucinatie**: het model verzint iets. Daarom geen vrije zinnen meer.
- **Eindset (holdout)**: vragen die je pas één keer draait als de code klaar is. Een set waarop je verbetert, wordt een ontwikkelset.

**Waarom zo?** "Vegetarisch" is ja of nee, dus dat hoort in code. Een model mag lezen en kiezen, niet beslissen.

**Toetsvragen**
1. Waarom bepaalt het model niet of een gerecht vegetarisch is?
2. Wat doet de code als het model "zonder ui" leest als "met ui"?
3. Waarom kwamen er vier eindsets, en waarom telt alleen de laatste?
4. Waarom schrijft de app de uitlegzin en niet het model?
5. Wanneer zouden embeddings meer opleveren dan de huidige aanpak?
