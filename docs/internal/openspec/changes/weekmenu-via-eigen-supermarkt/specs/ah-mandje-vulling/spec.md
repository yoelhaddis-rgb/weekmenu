## ADDED Requirements

### Requirement: Mandje-vulling zonder accounttoegang
Het systeem SHALL het AH-mandje van de klant vullen via een deep link die opent in de eigen, al-ingelogde AH-app of website van de klant, zonder op enig moment AH-inloggegevens van de klant te vragen, ontvangen of op te slaan.

#### Scenario: Mandje vullen via deep link
- **WHEN** de klant op de mandje-vul-link tikt
- **THEN** opent de AH-app of -website met de geselecteerde producten al toegevoegd aan het mandje van de klant, gebruikmakend van de bestaande AH-sessie van de klant

#### Scenario: Geen wachtwoordveld getoond
- **WHEN** de klant de mandje-vul-flow doorloopt, van melding tot geopend mandje
- **THEN** wordt de klant op geen enkel moment gevraagd een AH-wachtwoord in te voeren in het systeem

### Requirement: Actuele productdata voor de receptenpool
Het systeem SHALL actuele AH-prijzen, verpakkingsgroottes en bonusstatus bijhouden voor de kandidaatproducten van alle ingrediënten in de actieve receptenpool.

#### Scenario: Bijgewerkte bonusstatus
- **WHEN** de bonusstatus van een product in de receptenpool bij AH wijzigt
- **THEN** weerspiegelt het systeem deze wijziging uiterlijk bij de eerstvolgende geplande gegevensverversing

#### Scenario: Product buiten de receptenpool wordt niet bijgehouden
- **WHEN** een AH-product geen kandidaatproduct is van een ingrediënt in de actieve receptenpool
- **THEN** houdt het systeem geen prijs- of verpakkingsdata voor dat product bij

### Requirement: Controle en terugval van de mandjelink
Het systeem SHALL de mandjelink van een weekmenu controleren vóór verzending en de klant altijd een alternatief bieden als de link of een product niet werkt.

#### Scenario: Link of product werkt niet
- **WHEN** een product uit het mandje bij de controle niet beschikbaar blijkt of de link niet het verwachte resultaat geeft
- **THEN** stelt het systeem een alternatief product voor of toont het de boodschappenlijst als afvinklijst, zodat de klant het mandje handmatig kan vullen

#### Scenario: Wekelijkse controle vóór verzending
- **WHEN** de wekelijkse cyclus op vrijdag wordt voorbereid
- **THEN** controleert het systeem de gegenereerde mandjelink voordat de melding naar de klant gaat
