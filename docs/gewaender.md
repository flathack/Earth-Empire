# Gewänder der Bürger

Im Menü **Mein Volk wählen** kennzeichnet **Gewand** jede Vorschauepoche mit einem eigenen Schnitt. Die Auswahl der Epoche im Dialog gilt nur für die Vorschau. Die Zuordnung in Rust steuert auch das Modell im Spiel. Alle 44 Vorlagen haben mindestens eine Epoche mit einem eigenen Schnitt. In anderen Epochen verwenden die Bürger gemeinsame Grundformen und Farben. Die [ersten neun Gewänder](figuren.md) und die zwölf Entwürfe weiter unten ergänzen die folgenden Gruppen.

## Die übrigen 23 Vorlagen

Die Namen folgen der Reihenfolge von links nach rechts. Die letzte Gruppe zeigt die Finnen ein zweites Mal für den Vergleich der Körperformen.

| Figuren | Stand | Hang |
|---|---|---|
| Kelten, Finnen, Prußen, Schweden, Franken, Slawen | [Wolle](bilder/figuren/wool44.jpg) | [Schritt](bilder/figuren/wool44-hang.jpg) |
| Britonen, Sachsen, Hethiter, Khmer, Nabatäer, Etrusker | [Tuniken](bilder/figuren/tunics44.jpg) | [Schritt](bilder/figuren/tunics44-hang.jpg) |
| Karthager, Armenier, Georgier, Tibeter, Haudenosaunee, Muisca | [Gürtel](bilder/figuren/belts44.jpg) | [Schritt](bilder/figuren/belts44-hang.jpg) |
| Polynesier, Suaheli, Malier, Bengalen, Portugiesen, Finnen | [Schärpen](bilder/figuren/sashes44.jpg) | [Schritt](bilder/figuren/sashes44-hang.jpg) |

Die Quellen erläutern die Spielentwürfe für [Nord- und Mitteleuropa](nordgewaender.md), [Mittelmeerraum und Asien](ostgewaender.md) sowie [Amerika, Ozeanien, Afrika, Bengalen und Portugal](suedgewaender.md). Besonders Epoche IV benutzt auch spätere Vorbilder aus der Eisenzeit und Antike. Das Spiel hat keine eigene Epoche für diese Zeiträume.

Die Bilder zeigen eigene Modelle in der Reihenfolge der Tabellen. Die Vorlagen liefern einzelne Merkmale. Farben, Verteilung auf die sechs Personen, gekürzte Säume und Arbeitskleidung sind freie Entscheidungen. Moderne Beispiele und höfische Darstellungen belegen keine allgemeine Alltagstracht für die genannten Spielepochen.

## Webmuster und Schulterbahnen

[Standbild](bilder/figuren/stoffbahnen.jpg) · [Am Hang](bilder/figuren/stoffbahnen-hang.jpg) · [Akan in der Spielkamera](bilder/figuren/akan.jpg)

| Vorlage | Epochen | Anregung und Umsetzung |
|---|---|---|
| Maya | V–VII | Das [Lam Museum](https://lammuseum.wfu.edu/2024/06/maya-huipil/) beschreibt den Huipil als rechteckige Bluse. Im Spiel trägt das Oberteil ein erfundenes Webmuster über einem blauen Unterteil. |
| Azteken (AoC) | VI–VII | Die [Darstellung eines Tilmatli](https://aztecglyphs.wired-humanities.org/content/tilmatli-cst12) zeigt die gebundenen Ecken. Eine diagonale Kante deutet den Schulterumhang an. |
| Zapoteken (AoC) | V–VII | Der [Huipil HUI1074 des Museo Textil de Oaxaca](https://acervos.museotextildeoaxaca.org/index.php/Detail/objects/13361) regte die roten Töne und abgesetzten Nähte an. |
| Akan | VIII | Die [Asante-Webarbeit im Met](https://www.metmuseum.org/art/collection/search/894795) ist ein Prestigegewand. Das Spiel verwendet ein eigenes Muster aus farbigen Streifen und Feldern. |
| Äthiopier (AoC) | VII–VIII | Das [Beispiel für Shema](https://artsandculture.google.com/asset/ethiopian-shema-cloth-ethiopia/iwHfXdetVmiepQ?hl=en) verbindet weiße Baumwolle mit farbigen Abschlüssen. Die Spielversion hat eine grüne Schrägborte. |
| Kuschiten | IV–V | Die [Untersuchung zu Textilien in Sudan & Nubia 24](https://www.sudarchrs.org.uk/wp-content/uploads/2021/10/SARS_SN24_Yvanez.pdf#page=9) bespricht blau dekorierte Baumwolle. Im Spiel tragen die Figuren zwei blaue Saumbänder. |

## Falten, Gürtel und Besätze

[Standbild](bilder/figuren/falten.jpg) · [Am Hang](bilder/figuren/falten-hang.jpg)

| Vorlage | Epochen | Anregung und Umsetzung |
|---|---|---|
| Perser | IV | Ein breiter Gürtel und seitliche Falten greifen die Beschreibung der [achämenidischen Hofkleidung](https://www.iranicaonline.org/articles/clothing-ii/) auf. |
| Skythen (AoC) | IV | Die [Kleidung der pontischen Steppe](https://www.iranicaonline.org/articles/clothing-vii/) inspirierte den kurzen, vorn eingefassten Rock über einer Hose. |
| Sumerer | III–IV | [Frühdynastische Figuren im Met](https://www.metmuseum.org/ja/essays/early-dynastic-sculpture-2900-2350-b-c) zeigen Fransen und Wollbüschel. Gestaffelte, gewellte Stofflagen greifen das Relief auf. |
| Minoer (AoC) | IV | Der [Mundschenk im Museum Heraklion](https://www.heraklionmuseum.gr/en/exhibit/the-cup-bearer-fresco/) trägt einen verzierten Gürtel. Für die Spielfigur wurde er mit einem zweifarbig eingefassten Vorderstück kombiniert. |
| Phönizier (AoC) | IV | Die [Ausstellung zur Purpurfärbung](https://www.nmm.org.il/eng/Exhibitions/11966/The_Secrets_of_Purple_%7C_Time_capsule) liefert die Farbanregung. Der einzelne Längsstreifen und der breite Saum sind frei gestaltet. |
| Babylonier (AoC) | IV | Die [Stele Hammurabis im Louvre](https://collections.louvre.fr/en/ark%3A/53355/cl010174436) zeigt ein Gewand mit einer freien Schulter. Im Spiel liegt die asymmetrische Bahn über einer geschlossenen Tunika. |

## Prüfung

- `node tests/portrait.mjs stoff` rendert die Gruppen im Stand und am Hang in Full HD. Die Bilder liegen unter `build/people/stoff`.
- `node tests/solo-civ.mjs` prüft die [Markierung der Gewänder](bilder/figuren/akan-auswahl.jpg) in beiden Sprachen und rendert alle 44 Vorlagen in einer passenden Epoche. `node tests/person-epochs-live.mjs` prüft den Epochenwechsel und den Schutz fremder Daten.
- `PEOPLE_WOVEN=1 node tools/bench-people.mjs stoff` kombiniert jetzt alle 44 Schnitte. Der frühere isolierte Test mit 18 Schnitten mit 100 Bürgern und 100 Soldaten in Chromium auf der RTX 5070 Ti bei 1600 × 900 Pixeln erreichte bei 12, 38 und 78 Metern jeweils 60 FPS. Das 95. Perzentil lag bei höchstens 16,8 ms. Ein kurzer separater Test mit den Akan auf Titanisch in Epoche VIII ergab bei 1920 × 1080 mit sechs eigenen Einheiten 60 FPS. Das ist keine Messung einer vollständigen Schlacht.

## Abnahme aller 44 Vorlagen

Die Rust-Tests prüfen die Zuordnung zu den Spielepochen. Der Geometrietest in `tests/wardrobe.test.js` durchläuft alle 44 Schnitte auf sechs Körperformen in drei Detailstufen und wechselt zurück in die Nahansicht. Er prüft die Geometriedaten während einer Holzfällbewegung. Die Browserprüfung in `tests/solo-civ.mjs` rendert jede Vorlage in einer passenden Epoche. Die Aufnahmen zeigen ausgewählte Körperformen und Posen. Durchdringungen bei anderen Werkzeugen oder Gelenkwinkeln sind weiterhin möglich.

Auf der RTX 5070 Ti erreichten im isolierten Gruppentest mit allen 44 Schnitten 100 Bürger und 100 Speerträger bei 1600 × 900 in Chromium 60,01 FPS bei 12 und 38 Metern sowie 60,00 FPS bei 78 Metern. Das 95. Perzentil der Bildintervalle betrug höchstens 16,8 ms. Eine separate kurze Messung in der [Spielansicht mit Finnen](bilder/figuren/finnen44.jpg) auf Titanisch in Epoche VI mit sechs eigenen Einheiten ergab 60 FPS bei 1920 × 1080.

## Zwölf Bürgergesichter

Zwölf Gesichtsprofile teilen sich sechs Körperformen und die bestehenden Gewandschnitte. Pro Vorlage bleiben die Modelle über alle drei Detailstufen erkennbar. Nahmodelle besitzen eigene Kiefer-, Augen-, Nasen- und Mundmaße. Die beiden gröberen Stufen verwenden vereinfachte Köpfe.

Bei der Prüfung von #350 verlor Chromium 151 mit GPU-Compositing beim Aufbau des isolierten Tests den WebGL-Kontext auf der RTX 5070 Ti. Mit Vulkan und deaktiviertem GPU-Compositing lief `NO_COMPOSITOR=1 PEOPLE_WOVEN=1 node tools/bench-people.mjs faces350b` durch. 100 Bürger und 100 Soldaten bei 1600 × 900 erreichten auf 12, 38 und 78 Metern jeweils 60 FPS (P95 16,8 / 16,7 / 16,7 ms). Das misst nur die Figurengruppe ohne Spielwelt und Oberfläche.
