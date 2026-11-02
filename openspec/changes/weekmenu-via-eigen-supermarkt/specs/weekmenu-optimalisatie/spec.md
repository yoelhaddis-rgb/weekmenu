## ADDED Requirements

### Requirement: Hoogstens 2 keukens per week
Het systeem SHALL de 3 recepten van een week selecteren uit hoogstens 2 keuken-families, en bij gelijke score het menu met de minste keukens kiezen.

#### Scenario: Menu met twee keukens
- **WHEN** een menu met 2 keukens duidelijk goedkoper is dan elk menu uit één keuken
- **THEN** kiest het systeem dat menu en noemt de keuken met de meeste recepten eerst

#### Scenario: Nooit drie keukens
- **WHEN** een menu met 3 keukens goedkoper zou zijn dan elk menu met hoogstens 2
- **THEN** kiest het systeem toch een menu met hoogstens 2 keukens

### Requirement: Keuze van keuken(s) door de klant
Het systeem SHALL de klant laten kiezen uit welke keuken(s) zijn menu bestaat: geen voorkeur, één keuken (zelf gekozen of de voordeligste) of twee zelf gekozen keukens, en die keuze onthouden voor de volgende weken.

#### Scenario: Eén keuken gekozen
- **WHEN** de klant één keuken kiest
- **THEN** komen alle recepten van het menu en van de alternatieven uit die keuken

#### Scenario: Twee keukens gekozen
- **WHEN** de klant twee keukens kiest
- **THEN** komen in elk menu en elk alternatief recepten uit beide keukens voor

#### Scenario: Te weinig recepten
- **WHEN** met de gekozen keuken(s) geen menu mogelijk is
- **THEN** meldt het systeem dat en blijft het bestaande menu ongewijzigd

#### Scenario: Na bevestiging
- **WHEN** het menu al is bevestigd
- **THEN** wordt een wijziging van de keuze geweigerd

### Requirement: Variatie als voorkeur
Het systeem SHALL afwisseling tussen opeenvolgende weken als zachte voorkeur toepassen: een recept uit een keuken van het vorige menu (binnen 10 dagen) krijgt een kleine prijsstraf in de rangschikking, maar is niet verboden.

#### Scenario: Gelijke prijs
- **WHEN** twee menu's even duur zijn en één bevat recepten uit keukens van vorige week
- **THEN** kiest het systeem het menu dat daar niet uit bestaat

#### Scenario: Duidelijk goedkoper
- **WHEN** een menu uit dezelfde keuken als vorige week duidelijk goedkoper is
- **THEN** mag het systeem dat menu kiezen

### Requirement: Recepten wisselen door de klant
Het systeem SHALL de klant een recept uit het gekozen menu laten vervangen door elk ander recept met een leverbaar mandje, en per mogelijke wissel de meerprijs en de extra verspilling aan verse producten tonen.

#### Scenario: Wissel
- **WHEN** de klant een recept vervangt
- **THEN** wordt het mandje van het gekozen menu opnieuw berekend met zijn voorraad en correcties, en klopt de getoonde meerprijs met de nieuwe mandjekosten

#### Scenario: Niet na bevestiging
- **WHEN** het menu al is bevestigd
- **THEN** wordt een wissel geweigerd

### Requirement: Uitsluiting van recent gebruikte recepten
Het systeem SHALL recepten die in de afgelopen 4 weken aan de klant zijn voorgesteld uitsluiten van de selectie.

#### Scenario: Recent voorgesteld recept
- **WHEN** een recept in de afgelopen 4 weken aan de klant is voorgesteld
- **THEN** wordt dat recept niet opnieuw geselecteerd

#### Scenario: Te weinig beschikbare recepten
- **WHEN** door de uitsluiting geen enkele combinatie van 3 recepten mogelijk is
- **THEN** laat het systeem eerst de uitsluiting van de langst geleden voorgestelde recepten vervallen totdat er een combinatie mogelijk is

### Requirement: Verpakkingsgrootte-bewuste overlap
Het systeem SHALL bij het selecteren van recepten rekening houden met daadwerkelijke AH-verpakkingsgroottes, niet alleen met het voorkomen van dezelfde ingrediëntnaam in meerdere recepten.

#### Scenario: Volledige verpakking gedekt door meerdere recepten
- **WHEN** de opgetelde benodigde hoeveelheid van een ingrediënt over de 3 gekozen recepten exact overeenkomt met één beschikbare AH-verpakkingsgrootte
- **THEN** selecteert het systeem dat AH-product voor alle betrokken recepten, zodat de hele verpakking wordt gebruikt

#### Scenario: Gedeelde ingrediëntnaam zonder verpakkingsmatch
- **WHEN** twee recepten dezelfde ingrediëntnaam gebruiken maar de opgetelde hoeveelheid geen enkele beschikbare AH-verpakkingsgrootte volledig dekt
- **THEN** telt het systeem dit niet mee als verpakkingsoverlap bij het bepalen van de geschatte besparing

### Requirement: Prijsgewogen selectie
Het systeem SHALL de beste combinatie bepalen op basis van de mandjekosten plus de verspilde waarde van verse ingrediënten, niet op basis van het aantal verpakkingen.

#### Scenario: Gelijk aantal verpakkingen, ander restant
- **WHEN** twee combinaties evenveel verpakkingen vereisen maar de ene laat meer waarde aan ongebruikte verse ingrediënten over
- **THEN** krijgt de combinatie met de minste mandjekosten plus verspilde waarde de voorkeur

#### Scenario: Goedkoop restant weegt licht
- **WHEN** het enige verschil tussen twee combinaties een groot restant van een goedkoop vers product is
- **THEN** is het effect op de score evenredig met de waarde van dat restant

### Requirement: Alternatieven voor de klant
Het systeem SHALL naast de beste combinatie maximaal 2 alternatieve combinaties aanbieden die binnen een vaste marge van de beste score liggen, zodat de klant kan wisselen.

#### Scenario: Alternatieven binnen de marge
- **WHEN** er combinaties zijn waarvan de score binnen de marge van de beste score ligt
- **THEN** biedt het systeem de beste combinatie en maximaal 2 van deze alternatieven aan de klant aan

#### Scenario: Klant kiest een alternatief
- **WHEN** de klant een alternatieve combinatie kiest
- **THEN** wordt het mandje en de geschatte besparing voor die combinatie opnieuw bepaald

### Requirement: Houdbaarheidsklasse per ingrediënt
Het systeem SHALL onderscheid maken tussen verse (bederfelijke) ingrediënten, die binnen dezelfde week moeten overlappen, en houdbare ingrediënten (koelkast en droog), die via een geschatte voorraad over meerdere weken heen mogen overlappen.

#### Scenario: Bederfelijk ingrediënt zonder overlap binnen de week
- **WHEN** een vers ingrediënt in slechts één van de 3 recepten van de week voorkomt
- **THEN** behandelt het systeem dit niet als gedekt door een aankoop uit een eerdere week

#### Scenario: Restant dekt de volledige behoefte
- **WHEN** een houdbaar ingrediënt in een eerdere week is geadviseerd en het geschatte restant binnen de cooldown de volledige behoefte van de huidige week dekt
- **THEN** sluit het systeem dit ingrediënt uit van het mandje van de huidige week

#### Scenario: Restant dekt de behoefte maar deels
- **WHEN** het geschatte restant van een houdbaar ingrediënt binnen de cooldown kleiner is dan de behoefte van de huidige week
- **THEN** neemt het systeem een nieuwe verpakking van dat ingrediënt op in het mandje

#### Scenario: Houdbaar ingrediënt na afloop van de cooldown
- **WHEN** de cooldown van een eerder geadviseerd houdbaar ingrediënt is verstreken en een recept van de huidige week het nodig heeft
- **THEN** neemt het systeem dit ingrediënt weer op in het mandje van de huidige week

#### Scenario: Aangebroken blik of zakje
- **WHEN** een recept een deel van een blik of zakje gebruikt
- **THEN** telt het restant niet mee als voorraad voor een volgende week

### Requirement: Merk/productflexibiliteit voor staple-ingrediënten
Het systeem SHALL voor staple-ingrediënten kunnen kiezen tussen meerdere gelijkwaardige AH-producten, met voorkeur voor een product dat die week in de bonus is, mits dat product ook bijdraagt aan verpakkingsoverlap.

#### Scenario: Voorkeur voor bonusproduct bij gelijke overlapwaarde
- **WHEN** meerdere AH-producten een staple-ingrediënt gelijkwaardig vervullen voor de overlap van de week
- **THEN** kiest het systeem het product dat die week in de bonus is, indien beschikbaar

#### Scenario: Geen substitutie voor gerecht-bepalende ingrediënten
- **WHEN** een ingrediënt is gemarkeerd als gerecht-bepalend (niet-staple, bijvoorbeeld een specifieke vissoort)
- **THEN** past het systeem geen merk- of productsubstitutie toe op dat ingrediënt zonder dat deze ter review aan de klant wordt voorgelegd
