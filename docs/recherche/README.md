# Empire Earth I – Recherche für Dawn to Orbit

Stand 29.12.2026 · Betrachtet werden das Grundspiel und separat The Art of Conquest (Zeitalter der Eroberungen). Die Übersicht beschreibt das veröffentlichte Spiel. Sie enthält keine Spielressourcen und ist vom Godot-Projekt entkoppelt.

[Kartenskripte beider Gold-Profile](kartenskripte.md) · [Spielumfang, Kampagnenvergleich und Prüfplan](spielumfang.md)

[Alle 15 Epochen mit militärischen und wirtschaftlichen Schwerpunkten](epochen.csv) · [Forschung nach Wirkung und Epoche](forschung.md) · [Gebäude, Truppengattungen und Konter](einheiten.md) · [Befestigungen in öffentlichen Angaben](befestigungen.md)

## Was ein Epochenwechsel tatsächlich bewirkt

Das Grundspiel hat 14 Stufen. Die drei Abschnitte des Atomzeitalters sind eigene Spielstufen. Das Handbuch fasst sie historisch unter 1900–2000 zusammen. Die Zeitrahmen im CSV folgen dem englischen Handbuch und sind Spielperioden. Einzelne Jahreswerte weichen in Community-Listen ab. Eine separate Eisenzeit gibt es in dieser Folge nicht. Auf Bronze folgt das frühe Mittelalter. [H, Inhaltsverzeichnis und S. 65, 75–77, 271]

| Vorgang | Voraussetzung und Ort | Folge |
|---|---|---|
| Aufstieg | Zwei weitere anrechenbare Gebäude errichten, Ressourcen ansparen, in Stadtzentrum oder Hauptstadt starten. Häuser und Kornspeicher zählen nicht. | Laufender Auftrag wird beendet, dann erhält der Aufstieg Vorrang. Neue Optionen werden zugänglich. |
| Forschung | Passendes Gebäude und Ressourcen. Der Auftrag belegt dessen Warteschlange. | Verbessert etwa Sammelrate, Heilung oder Gebäudesicht. |
| Typwechsel | Verfügbare Modernisierung im Ausbildungsgebäude kaufen. | Bereits vorhandene Exemplare desselben Typs wechseln mit. Auch die künftige Ausbildung ändert sich. |
| Attributverbesserung | Militärischen Einheitentyp auswählen und in einzelne Werte investieren. | Spezialisierung innerhalb eines Typs, etwa auf Reichweite oder Widerstandskraft. |
| Siedlungsausbau | Bürger in eine Niederlassung aufnehmen. | Aus dem Rohstofflager entstehen Stadtzentrum und Hauptstadt. Die Besetzung wirkt sich auch auf den Ertrag abgegebener Bodenschätze aus. |

Bei einem späteren Spielstart sind frühere Forschungen und Modernisierungen bereits berücksichtigt. Der Turniermodus reduziert unter anderem Aufstiegskosten. Für Preisvergleiche müssen Modus, Startstufe, Ausgabe und Zivilisationsboni feststehen. [H, S. 30–31 und Kapitel über Einheiten und Gebäude]

## Wirtschaft, Bevölkerung und Sieg

- Nahrung finanziert insbesondere Bürger und Landstreitkräfte. Sammeln, Jagd, Fischfang und Landwirtschaft stellen verschiedene Bezugswege dar. Die Bedeutung der Landwirtschaft steigt mit den Verbesserungen des Kornspeichers. [H271, S]
- Holz bindet Schiffbau, viele Gebäude, Bogenwaffen und Belagerung an dieselbe Lieferkette. Stein wird unter anderem für Verteidigungsanlagen benötigt. Gold und Eisen bedienen unterschiedliche Truppengattungen. Rohstoffkosten sind pro Einheit zu prüfen. [H272, S]
- Das globale Einheitenlimit wird auf die Spieler verteilt. Manche Truppen benötigen mehrere Plätze. Krankenhausforschung kann die eigene Grenze anheben. Häuser unterstützen lokale Moral im Umfeld eines Zentrums. [H, S. 30 und Gebäudekapitel]
- Ein Wunder kann ab der Kupferzeit möglich sein. Die Partieeinstellungen bestimmen, wann es tatsächlich verfügbar ist. Für einen Wundersieg müssen genügend Wunder gleichzeitig über eine vorgegebene Zeit erhalten bleiben. Bei Zerstörung entfällt auch die jeweilige Wirkung. [H, S. 155–161]

| Wunder | Strategische Wirkung |
|---|---|
| Turm zu Babel | Priester beeinflussen Gruppen. |
| Ischtar-Tor | Mauern und Türme halten mehr aus. |
| Zeustempel | Einheiten regenerieren Lebenspunkte. |
| Bibliothek von Alexandria | Feindliche Bauwerke werden sichtbar. |
| Leuchtturm von Pharos | Gewässer und dortige Einheiten werden aufgedeckt. |
| Römisches Kolosseum | Verschiebt Bevölkerungskapazität zugunsten des Besitzers. Mehrere eigene Exemplare addieren diesen Effekt nicht. |

## Erweiterung abgrenzen

In The Art of Conquest ist die Raumfahrt an passende Karten gebunden. Ein Raumdock baut unter anderem Transporter, Korvetten und Trägerschiffe. Eine orbitale Station unterstützt die Moral. Raketenabwehr und neue Forschungen erweitern bereits vorhandene Systeme. Die vordefinierten Zivilisationen erhalten eigene Besonderheiten, beispielsweise britische Spezialeinheiten oder den US-Markt. Diese Unterschiede betreffen auch Partien vor der Weltraumstufe. [A, M]

## Konsequenzen für unseren Prototyp

Der aktuelle Mechaniktest verdoppelt beim Wechsel von Bronze zu Eisen gleichzeitig Ertrag und Turmschaden. Das ist eine eigene Testregel. Für den nächsten Versuch bietet sich an, die Freischaltung einer Epoche getrennt vom Kauf einer wirtschaftlichen Verbesserung und einer militärischen Modernisierung zu testen. So lässt sich messen, ob die Spieler zwischen Sofortverteidigung und längerfristigem Wachstum tatsächlich abwägen. Die Mustersiedlung bleibt eine separate Grafikstudie.

## Quellen und Grenzen

- [H – Offizielles englisches Handbuch der Steam-Ausgabe](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/254760/manuals/EE_Manual.pdf?t=1779813922). [Aufstieg und Forschung](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/254760/manuals/EE_Manual.pdf?t=1779813922#page=65) sowie [Beispiel für Modernisierung](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/254760/manuals/EE_Manual.pdf?t=1779813922#page=77).
- [H271 – Technologiebaum, PDF-Seite 271](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/254760/manuals/EE_Manual.pdf?t=1779813922#page=271). Erste Verfügbarkeit und ungefähre Effekte.
- [H272 – Referenztabelle, PDF-Seite 272](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/254760/manuals/EE_Manual.pdf?t=1779813922#page=272). Enthält auch einzelne Waffenarten, Angriffs- und Lebenswerte sowie Rohstoffarten.
- [A – Handbuch der Erweiterung, Spiegel](https://manualmachine.com/gamespc/empireearththeartofconquest/1118660-user-manual/). [M – MobyGames zur Erweiterung](https://www.mobygames.com/game/8037/empire-earth-the-art-of-conquest/).
- [D – Deutsche Epochenübersicht](https://clan-gamea-empireearth.de.tl/Epochen.htm). [S – StrategyWiki zur Wirtschaft](https://strategywiki.org/wiki/Empire_Earth/Resources).

Die Tabellen bündeln Inhalte nach Funktion. Sie sind kein vollständiger Datensatz aller Einzelwerte. Die lokalen Tabellen enthalten jetzt Preis- und Zeitfelder. Tatsächliche Werte im laufenden Spiel, Modifikatoren der jeweiligen Patchstände und die vollständige Liste der Erweiterungsinhalte sind offen. Eine vollständige Partie wurde nicht gemessen.

## Lokaler Datenabgleich

Die vom Nutzer bereitgestellte Gold-Installation enthält zwei separate Datenarchive und je ein Technologieblatt. Die Auswertung liest die Tabellen für Technologiebaum und Objekte. Die Einzelwerte und das Auswertungsskript bleiben im ignorierten Ordner `local/recherche/`. Sie sind keine Abhängigkeit des Spiels. Die Readmes nennen Version 2.0 und 1.0, was allein den Patchstand der Programmdateien nicht beweist.

Die 96 Grundspiel-Einträge des internen Typs 0 enthalten drei Gerüste, vier ausdrücklich ungenutzte Datensätze und einen Platzhalter. Die übrigen 88 passen nach Epoche und Forschungsort zum Faltblatt. Die Angabe von 150 Technologien in der Einleitung des Handbuchs ist daher nicht mit der Anzahl dieses einen Datensatztyps gleichzusetzen. Upgrades und Ausbau haben eigene Typcodes. Die Objektdatei umfasst auch Szenarioelemente. Die Anzahl ihrer Zeilen ist keine Anzahl spielbarer Einheiten.

Das Erweiterungsblatt nennt außerdem eine Besonderheit pro Zivilisation. Beispiele sind griechische Brandpfeile, französische Tarnung ruhender Truppen, der US-Markt und japanische Cyber-Ninjas. Die technische Zuordnung verteilt sich über mehrere Klassen.

## Vertiefung der lokalen Analyse

Die lokale Suchansicht liegt in `local/recherche/Katalog.html`. Sie enthält für beide Ausgaben je 40 Tabellen. Die lokale README dokumentiert Feldbedeutungen, Grenzen und den erneuten Export. Diese Dateien sind nur auf dem Rechner mit der Auswertung verfügbar.

- Der Einheitenvergleich zeigt den Grundangriff, die Ziel-Lebenspunkte und getrennte Werte für Waffen- und Familienbeziehungen. Das Grundspiel führt 55 Zielfamilien, die Erweiterung 60. Die [Laufzeituntersuchung](laufzeit.md) beschreibt den direkten Trefferpfad, Rundung, Moral und die KI-Gegenwehr.
- Der Abgleich mit dem Konvertierungsprotokoll des Grundspiels bestätigt 975 von 976 Effektverweisen. Der [positionsgenaue Rust-Abgleich](../regelkatalog.md#die-976-effektverweise) lokalisiert eine Ersetzung an Position 3 im Startereignis. Beide Datenbanken referenzieren denselben bereits anderweitig verwendeten Eintrag. Das Erweiterungsarchiv enthält kein entsprechendes Protokoll.
- Alle 88 zuvor ermittelten Forschungskandidaten des Grundspiels lassen sich zu konkreten Effekten verfolgen. Ein Auftrag kann die Werte einer Gruppe ändern und zugleich eine Folgetechnologie freischalten.
- Alle verwendeten KI-Profilnamen konnten in beiden Archiven Skripten zugeordnet werden. Die Regeln unterscheiden beispielsweise zwischen einem manuell erteilten Angriff und einer selbständig begonnenen Verfolgung. Strategische Computerprofile sind nur teilweise entschlüsselt.
