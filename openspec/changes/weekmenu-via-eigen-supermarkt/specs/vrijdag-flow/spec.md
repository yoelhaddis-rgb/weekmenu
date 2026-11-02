## ADDED Requirements

### Requirement: Opt-in voor WhatsApp-berichten
Het systeem SHALL een klant alleen WhatsApp-berichten sturen na een expliciete opt-in van die klant.

#### Scenario: Klant zonder opt-in
- **WHEN** een klant geen opt-in voor WhatsApp-berichten heeft gegeven
- **THEN** stuurt het systeem geen WhatsApp-bericht naar die klant

### Requirement: Wekelijkse vrijdagmelding
Het systeem SHALL de klant elke vrijdag een melding sturen met het weekmenu, de geschatte besparing en een link naar de reviewpagina.

#### Scenario: Melding met menu en besparing
- **WHEN** de wekelijkse cyclus op vrijdag wordt uitgevoerd
- **THEN** ontvangt de klant een melding met de 3 geselecteerde recepten, een geschat besparingsbedrag en een link naar de reviewpagina

### Requirement: Besparing eerlijk berekend en toegelicht
Het systeem SHALL de besparing per portie tonen als verschil tussen een HelloFresh-referentieprijs zonder bezorgkosten en de mandjekosten per portie zonder AH-bezorgkosten, met vermelding van datum, bron en aannames, en nooit vergeleken met een introductiekorting.

#### Scenario: Besparing met toelichting
- **WHEN** het systeem een besparing toont
- **THEN** staan bij het bedrag de datum van de referentieprijs, de aanname dat bezorgkosten bij beide apart zijn en de mededeling dat het om kernproducten gaat

#### Scenario: Referentieprijs verouderd
- **WHEN** de referentieprijs van HelloFresh ouder is dan 30 dagen
- **THEN** toont het systeem geen besparingsbedrag totdat de referentieprijs opnieuw is gecontroleerd

### Requirement: Reviewpagina via een tokenlink
Het systeem SHALL de review aanbieden via een mobielvriendelijke webpagina die opent via een persoonlijke link met een token per klant per week, zonder login, en die verloopt aan het einde van die week.

#### Scenario: Pagina openen via de link
- **WHEN** de klant op de link uit de melding tikt
- **THEN** opent een mobielvriendelijke pagina met het menu, de besparing, de eventuele twijfelgevallen en de knop naar het AH-mandje, zonder dat de klant hoeft in te loggen

#### Scenario: Verlopen token
- **WHEN** de klant de link opent nadat de week is verstreken
- **THEN** toont de pagina een melding dat het menu is verlopen en verwijst naar het nieuwe menu

### Requirement: Opt-out reviewstap vóór mandje-vulling
Het systeem SHALL alleen een reviewstap tonen wanneer er onzekere ingrediëntsubstituties of pantry-aannames zijn die bevestiging vereisen; bij afwezigheid daarvan kan de klant direct van de reviewpagina naar het gevulde mandje.

#### Scenario: Directe doorstroom zonder twijfelgevallen
- **WHEN** alle ingrediëntsubstituties van de week hoge zekerheid hebben en er geen pantry-aanname hoeft te worden bevestigd
- **THEN** kan de klant met één tik vanaf de reviewpagina naar het gevulde mandje, zonder tussenliggend reviewscherm

#### Scenario: Reviewstap bij onzekere substitutie
- **WHEN** een ingrediëntsubstitutie van lage zekerheid is
- **THEN** toont de reviewpagina deze substitutie aan de klant en biedt de mogelijkheid deze af te wijzen vóórdat het mandje gevuld wordt

#### Scenario: Pantry-aanname boven de drempel
- **WHEN** een pantry-aanname rust op een schatting waarbij minstens 50% van de cooldown van dat ingrediënt is verstreken
- **THEN** toont de reviewpagina deze aanname ter bevestiging

### Requirement: Cold start en correctie van pantry-aannames
Het systeem SHALL bij het eerste gebruik een korte checklist met staples tonen en de klant een onjuiste "heb je waarschijnlijk al"-aanname laten corrigeren.

#### Scenario: Eerste gebruik
- **WHEN** een klant de reviewpagina voor het eerst opent
- **THEN** toont het systeem een checklist met staples waarop de klant aangeeft welke hij al in huis heeft

#### Scenario: Klant corrigeert een foute aanname
- **WHEN** het systeem aanneemt dat de klant een houdbaar product nog heeft, en de klant geeft aan dat dit niet zo is
- **THEN** wordt dat product alsnog toegevoegd aan het mandje van die week
