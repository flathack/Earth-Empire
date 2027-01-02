# 3D-Gebäude für Dawn to Orbit

[Druckfassung vom 01.01.2027](gebaeude.pdf) · [Produktionsliste als CSV](gebaeude.csv) · [Bildauswahl zum lokalen Öffnen](gebaeude.html) · [Lieferstandard](lieferung.md) · [Maßstab und Zugänge](../bauen.md)

**25 Gebäudetypen** stehen im Spielkatalog. Dazu kommen **14 Motive in der Produktionsplanung**, darunter ein Handelsmarkt mit GLB im Archiv. Weitere Sonderbauten und Landschaftselemente stehen unten separat. Für einen ersten externen Auftrag empfehle ich das Wohnhaus, die drei aufeinander aufbauenden Verwaltungsgebäude, die Kaserne und das Feld. Damit lässt sich der Maßstab eines ganzen Dorfes prüfen.

## Was pro Epoche gebraucht wird

Die mittlere Spalte nennt die ersten Einsätze laut [Modellinventar](../../tools/check-models.mjs). Frühere Gebäude bleiben bis zum Ende ihres unten angegebenen Zeitraums im Bestand. Die rechte Spalte enthält **Gestaltungsvorschläge**, auch für noch offene Modelle. Ein Stilwechsel erfordert keine neue Spielregel. Die Epochen I bis XIV gelten für beide Profile, XV nur für AoC.

| Epoche | Erstmals im Modellinventar | Vorschlag für die 3D-Produktion |
| --- | --- | --- |
| I · Vorzeit | Siedlung, Stadtzentrum, Hauptstadt, Wohnhaus, Kaserne, Tempel, Wachturm | Lager mit Feuerstelle, Hütten aus Holz und Häuten, offener Versammlungsplatz, Aussichtspfosten. Die drei Verwaltungsstufen durch Umfang und Nebenbauten unterscheiden. |
| II · Steinzeit | Hafen, Bogenschießplatz | Pfostenhäuser mit Schilfdach, Bootsrampe mit Einbaum, Zielscheiben und einfache Holzfestung. |
| III · Kupferzeit | Mauer, Tor, Stall, Feld, Kornspeicher, Hospital, Universität und sechs Weltwunder | Lehmziegel, Speicher auf Pfählen, Innenhöfe, Palisaden mit Eckstücken und begehbare Tore. |
| IV · Bronzezeit | Belagerungswerkstatt | Werkhof mit Hebekran, Steinmauerwerk, Bronzebeschläge und Stadtportale. |
| V · Frühes Mittelalter | Bestehende Typen | Langhäuser, Holzschindeln, Erdwälle, gedeckte Marktstände als Umgebung. |
| VI · Mittelalter | Bestehende Typen, letzte Katalogstufe des Bogenschießplatzes | Fachwerk, steinerner Wehrgang, Zugtor, Speicher mit Flaschenzug. |
| VII · Renaissance | Bestehende Typen | Verputzte Stadthäuser, Arkaden, Innenhofuniversität, Bastionen und Geschützwerkstatt. |
| VIII · Imperialzeitalter | Bestehende Typen | Handelsmarkt, Lagerhäuser am Kai, symmetrische Kasernenhöfe und Erdschanzen. |
| IX · Industriezeitalter | Bestehende Typen, letzte Katalogstufe des Stalls | Backstein, genietete Stahlträger, Dampfantriebe, Fabrikschornsteine und Güterkräne. |
| X · Atomzeitalter – Erster Weltkrieg | Flugplatz, Marinewerft | Graspiste mit Hangar, Trockendock, Panzerfertigung, Flugabwehr und Stacheldraht. |
| XI · Atomzeitalter – Zweiter Weltkrieg | Bestehende Typen | Betonpiste, Splitterschutzwälle, getarnte Hallen und befestigte Geschützstellungen. |
| XII · Atomzeitalter – Moderne | Bestehende Typen | Stahlbeton, verglaste Fassaden, Raketenstellung, Radar, Hangartore und Rollwege. |
| XIII · Digitalzeitalter | Bestehende Typen | Robotikfabrik und Labor, automatisierte Logistik, Sensorstation und Radarflugabwehr. |
| XIV · Nanozeitalter | Bestehende Typen | Reinräume, modulare Fertigung, Forschungskomplexe und abgeschirmte Energieversorgung. |
| XV · Weltraumzeitalter | Bestehende AoC-Typen auf passenden Karten | Weltraumhafen, Orbitalstation, automatisierte Farm, planetare Abwehr. Für Monde zusätzlich druckfeste Wohn- und Arbeitsmodule mit Schleusen vorsehen. |

## Gebäude im Spielkatalog

Die Links zeigen jeweils ein Beispiel. Für die filterbare Galerie öffne [gebaeude.html](gebaeude.html) im lokalen Projekt neben den Bildordnern `live` und `needs`. Die [CSV](gebaeude.csv) führt die Varianten mit Bildadresse und Modell-ID auf. Insgesamt umfasst die CSV 173 Ansichten. Die Spalten X, Y und Z geben die Ausdehnung des abgebildeten Modells an, keine verbindliche Baufläche. Die 159 Bestandsansichten umfassen auch ältere Kartenformate und Größen. Ein Katalogeintrag belegt weder die endgültige Grafikfreigabe noch die Verfügbarkeit auf jeder Karte. Für große Karten die Variante mit der Endung `-continental` bevorzugen, sofern vorhanden.

| Gebäude | Epochen | Worauf das Modell achten muss |
| --- | --- | --- |
| [Siedlung](live/settlement-s0-continental.webp) | I–XV | Erste Verwaltungsstufe, ein Geschoss, ausbaufähiger Grundriss |
| [Stadtzentrum](live/town-s0-continental.webp) | I–XV | Zweite Stufe, 8 × 5 m Baukörper und 1,80 × 2,20 m Tor |
| [Hauptstadt](live/capital-s0-continental.webp) | I–XV | Dritte Stufe mit repräsentativem Aufbau am selben Standort |
| [Wohnhaus](live/house-s0-v1-continental.webp) | I–XV | Drei Varianten pro Baustil, maßstäbliche Türen und Schlafplätze |
| [Feld](live/farm-s0-continental.webp) | III–XV | Nutzpflanzen, zwei Wege, freier Arbeitsplatz in der Mitte, abgebrannter Zustand |
| [Kornspeicher](live/granary-s0-continental.webp) | III–XV | Laderampe, Säcke, Lagerraum und zugängliche Abgabestelle |
| [Tempel](live/temple-s0-continental.webp) | I–XV | Austauschbare kulturelle Fassaden, Säulen und freier Zugang |
| [Hospital](live/hospital-s0-continental.webp) | III–XV | Eingangsbereich, Betten und Platz für Tragen |
| [Universität](live/university-s0-continental.webp) | III–XV | Lehrgebäude mit Bibliothek und erkennbarem Forschungstrakt |
| [Kaserne](live/barracks-s0-continental.webp) | I–XV | Mannschaftsraum, Waffengestelle, breiter Ausgang zum Übungsplatz |
| [Bogenschießplatz](live/archery-s0.webp) | II–VI | Schießbahn, Zielscheiben und Materiallager |
| [Stall](live/stable-s0.webp) | III–IX | Pferdeboxen, Futter, Tränke und breite Ausfahrt |
| [Belagerungswerkstatt](live/siege-s0.webp) | IV–XV | Sechs Varianten vom Montagehof bis zur schweren Fertigung |
| [Hafen](live/dock-s0.webp) | II–XV | Landzugang nach +Z, Steg nach −Z, Entladegang mit mindestens 2,12 m Kopffreiheit über Deck |
| [Marinewerft](live/navalYard-s2.webp) | X–XV | Trockendock, Schienen, Kran, freie Ausfahrt und Wassertiefe |
| [Flugplatz](live/airfield-s2-continental.webp) | X–XV | Hangar, Tower, Rollweg, Befeuerung und separate Piste von 100 × 8 m auf Großkarten |
| [Wachturm](live/tower-s0.webp) | I–XV | Zugang und erhöhte Plattform, später Beobachtungs- oder Sensorkopf |
| [Mauer](live/wall-s0.webp) | III–XV | Segmente, Übergänge, Endstücke und zerstörte Lücken |
| [Tor](live/gate-s0.webp) | III–XV | Passend zur Mauer, bewegliche Flügel und Durchfahrt |
| [Turm zu Babel](live/babel-s0.webp) | III–XV | Gestufter Turm und begehbare Rampen |
| [Ischtar-Tor](live/ishtar-s0.webp) | III–XV | Glasierte Ziegel, Reliefs und monumentaler Durchgang |
| [Zeustempel](live/zeus-s0.webp) | III–XV | Säulenhalle, Giebel, Treppen und Kultfigur |
| [Bibliothek von Alexandria](live/alexandria-s0.webp) | III–XV | Lesesäle, Höfe und Schriftrollenregale |
| [Leuchtturm von Pharos](live/pharos-s0.webp) | III–XV | Turmgeschosse und separater Leuchtaufsatz |
| [Kolosseum](live/colosseum-s0-continental.webp) | III–XV | Elliptische Arena, Arkaden, Ränge und Zugänge |

## Offene Produktion

Diese 14 Motive stammen aus dem [Bedarfskatalog](bedarf.md). Die Epochen geben die Gestaltung der jeweiligen Studie an. Die Freischaltung im Spiel ist dafür noch nicht festgelegt. Die Bilder sind Entwürfe. Der [Handelsmarkt](../../assets/models/market/README.md) liegt zusätzlich als hochauflösendes Archivmodell vor. Vor einem Einbau sind Rechte, Optimierung und Integration zu prüfen.

| Entwurf | Epoche | Getrennt modellieren |
| --- | --- | --- |
| [Festung](needs/garrison.webp) | II | Hof, Türme, Tor und Garnisonsräume |
| [Palisade](needs/palisade.webp) | III | Gerade, Ecke, Abschluss und beschädigter Abschnitt |
| [Handelsmarkt](needs/market.webp) | VIII | Markthalle, Stände, Waren und Anlieferung |
| [Panzerfabrik](needs/tank-works.webp) | X | Montagehalle, Laufkran, Tor und Ausfahrt |
| [Flugabwehrstellung](needs/fixed-flak.webp) | X | Sockel, drehbare Lafette, höhenverstellbare Rohre |
| [Raketenbasis](needs/missile-base.webp) | XII | Leitstand, Schacht, Deckel und Startanlage |
| [Roboterfabrik](needs/robot-works.webp) | XIII | Fertigungslinie, Greifarme und Auslieferungstor |
| [Robotiklabor](needs/robot-lab.webp) | XIII | Testkammer, Labor und Sensoren |
| [Radarflugabwehr](needs/radar-flak.webp) | XIII | Antenne, Drehkranz und Startbehälter |
| [Roboterfarm](needs/automated-farm.webp) | XV | Anbauflächen, Wartungswege und Ernteeinheiten |
| [Planetare Raketenabwehr](needs/orbital-flak.webp) | XV | Ortung, Abfangsilos und Leitstand |
| [Raumgeschütz](needs/orbital-cannon.webp) | XV | Sockel, Richtmechanik und Energiezufuhr |
| [Weltraumhafen](needs/space-dock.webp) | XV | Startrampe, Wartungsturm und Anschluss zum Weltraum |
| [Orbitalstation](needs/orbital-station.webp) | XV | Andockstellen, Habitat, Energieflächen und Radiatoren |

## Sonderbauten und Umgebung

Diese Motive sind gesondert zu prüfen. Einige eignen sich als austauschbare Gebäudeteile oder Szenariokulissen. Sie zählen nicht zu den 39 Positionen der Kernliste.

- **Kultur und Religion** – Priesterturm, Pagode, orthodoxe Kirche und Moschee. Für unterschiedliche Völker zunächst Dach, Wandmaterial, Ornamentik und Grundrissvarianten am selben Bauplatz planen.
- **Verteidigung** – Bambusbefestigung mit Mauer, Tor und Turm, Stacheldraht, Bunker und Radarzentrum.
- **Forschung und Raumfahrt** – Zeitmaschine, Forschungszentrum für Überlichtantriebe, Forschungswächter und Teleporter. Für Mehrplanetenkarten zusätzlich Landefeld, Schleusenkorridor, Lebenserhaltung und Rohstoffdepot als Entwürfe abstimmen.
- **Wege und Gewässer** – [Holzbrücke](extras/river-bridge.webp), [Seilbrücke](needs/andes-bridge.webp), [Bogenbrücke](needs/road-bridge.webp), Stege, Furten, Wegkreuzungen und [Leuchtfeuer](needs/atoll-beacon.webp).

## Was pro Auftrag geliefert werden soll

1. **Maßstab** – Ein Meter je Welteinheit. In Nah- und Strategieansicht mit einem Bürger am Eingang prüfen. Gebäude frei platzierbar halten. Für Flugzeuge, Schiffe, Pferde und Fahrzeuge die tatsächliche Durchfahrt freihalten.
2. **Varianten** – Der Renderer verwendet für viele Familien vier Gruppen von I–V, VI–VIII, IX–XI und XII–XV. Abweichende Freigaben und eigene Formen folgen der CSV. Die 15 Stilvorschläge oben sind ein Ausbauziel.
3. **Zustände** – Baustelle und Gerüst, fertiger Bau, Schäden, Brand und Ruine. Bewegliche Teile wie Tore, Kräne und Radar getrennt liefern. Im [Umweltkatalog](umwelt.md) sind bereits 15 Baustellen- bzw. Fundamentansichten und 34 Ruinenansichten dokumentiert.
4. **Dateien** – Bearbeitbare Blender-Datei, GLB, Detailstufen, PBR-Texturen mit Normalmap und ORM, Vorschaubilder und Lizenznachweis gemäß [Lieferstandard](lieferung.md).
