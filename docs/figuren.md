# Bürger und Soldaten der Flusssiedlung

[Alle 44 Gewänder](gewaender.md) sind in der Vorschau markiert. Die [aktuelle Gesichtsansicht](bilder/figuren/kopf44.jpg) zeigt die feineren Brauen, Nasenflügel und Lippen. Die sechs Profile unterscheiden sich auch in Lippenfülle und Brauenbogen. Beim älteren Modell kommen Schattierungen an Augen und Stirn hinzu. Die Mimik bleibt auf Blick und Lidschlag beschränkt.

## Sechs weitere Gewänder (#323)

[Stand](bilder/figuren/stoffe323.jpg) · [Schritt am Hang](bilder/figuren/stoffe323hang.jpg) · [Japaner in der Spielkamera](bilder/figuren/stoffe323spiel.jpg)

Die Reihenfolge im Vergleichsbild entspricht den Zeilen der Tabelle. Rust ordnet die Schnitte den eigenen Bürgern zu. Die Einteilung in Spielepochen ist eine Annäherung. Die Gewänder sind eigene, für die Arbeit gekürzte Entwürfe. Der Bezug zu einer Vorlage beschreibt die Kleidung, nicht die Herkunft einer einzelnen Figur.

| Vorlage | Epoche | Gestaltung und Quelle |
|---|---|---|
| Römer | IV–V | Zwei gewebte Längsstreifen auf hellem Stoff greifen die Tunika auf einer [Porträtmaske aus dem römischen Ägypten](https://www.metmuseum.org/art/collection/search/547698) auf. |
| Nordleute | V–VI | Lange Ärmel, Beinwickel und eine Variante mit Trägern und Spangen orientieren sich an der [Kleidungsübersicht des dänischen Nationalmuseums](https://en.natmus.dk/historical-knowledge/denmark/prehistoric-period-until-1050-ad/the-viking-age/the-people/clothes-and-jewellery/). |
| Mongolen | VI | Breiter Taillenbesatz und eingefasste Ärmel folgen Anregungen aus [The World of Khubilai Khan](https://www.metmuseum.org/exhibitions/listings/2010/khubilai-khan). Die höfischen Stoffe sind für die Spielfiguren vereinfacht. |
| Japaner | VII–VIII | Überkreuzter Kragen und breiter Obi nach der [Kimono-Übersicht des V&A](https://www.vam.ac.uk/articles/kimono). Ärmellänge und Saum sind an die Arbeit mit Werkzeug angepasst. |
| Koreaner (AoC) | VII–VIII | Die Jacke hat ein seitliches Bindeband über einem kontrastierenden Unterteil. Das [Jeogori im Met](https://www.metmuseum.org/art/collection/search/853920) ist ein modernes Beispiel für die Verschlussform. Die historische Ausführung bleibt zu prüfen. |
| Chinesen (AoC) | VII–VIII | Das quadratische Brustfeld greift das Format eines [Ming-Rangabzeichens](https://www.metmuseum.org/art/collection/search/44079) auf. Die Raute ist ein erfundenes Teamzeichen. Das Kleidungsstück stellt keine historische Arbeitsuniform dar. |

Kragen, Webstreifen und Unterstoff folgen derselben gefalteten Oberfläche und bewegen sich mit Hüfte und Schulter. Für den Bildvergleich `node tests/portrait.mjs stoffe` ausführen. Für den Gruppentest mit allen sechs Schnitten `PEOPLE_WOVEN=1 node tools/bench-people.mjs stoffe` verwenden.

Chromium auf der RTX 5070 Ti bei 1600 × 900 erreichte im isolierten Gruppentest mit 100 Bürgern und 100 Soldaten bei 12, 38 und 78 m jeweils 60 FPS. Bei 12 m wurden 12.979.522 Dreiecke gezeichnet, bei 78 m noch 971.298. Bei gleichzeitig hoher CPU-Last durch parallele Kompilierung und weitere Tests lagen die Werte im ersten Lauf bei 26,28, 36,74 und 38,71 FPS. Die Last war unkontrolliert. Der Vergleich erlaubt keine Aussage über den isolierten Aufwand der Stoffe.

In der vollständigen Spielansicht auf Titanisch mit sechs Einheiten der eigenen Partei wurden bei 1920 × 1080 kurzzeitig 60 FPS gemessen. `node tests/solo-civ.mjs` prüft die japanische Vorlage in Epoche VII und die 235 Plätze aus Grundwert, Völkerbonus und Hygiene I. Die Aufnahme liegt unter `build/civilizations/japan.png`.

## Blick und Lidschlag (#323)

[Vier Nahaufnahmen](bilder/figuren/blick323.jpg) zeigen die Augen nach 0, 36, 80 und 400 ms. Zum Nachstellen bei laufendem Server `node tests/portrait.mjs blick` ausführen. Die Bilder liegen unter `build/people/blick/eye-*.png`.

Rust berechnet den Lidschlag und kurze seitliche Blickwechsel aus der individuellen Kennung und der Animationszeit. Beim Zielen und Arbeiten bleibt der Blick geradeaus. Zwei Gelenke unter dem Hals bewegen Lider und Augen nur am detailreichen Kopf. Das Skelett behält beide Gelenke auch in den gröberen Stufen für den Modellwechsel. Die Darstellung benötigt keine neuen Nachrichten oder Speicherfelder.

In zwei isolierten Messungen mit 200 Figuren bei 1600 × 900 auf der RTX 5070 Ti erreichte Chromium bei 12 m 58,06 und 60,00 FPS. Bei 38 und 78 m waren es jeweils 60,00 und 60,01 FPS. Das 95. Perzentil lag bei höchstens 16,8 ms. Ein kurzer Lauf im Spiel auf Titanisch bei 1920 × 1080 erreichte 60 FPS. Eine volle Schlacht unter Last bleibt separat zu prüfen. Aus nächster Nähe sind insbesondere Brauen und Lider noch kantig.

## Bürger und Völkerwahl (#319)

[Spielkamera](bilder/figuren/kamera319.jpg) · [Sechs Körperformen](bilder/figuren/koerper319.jpg) · [Bodenkontakt](bilder/figuren/hang319.jpg) · [Gruppe](bilder/figuren/gruppe319.jpg)

Die [Völkerwahl](voelker.md) bestimmt die Kleidung der eigenen Bürger. Körpergröße, Schultern, Hüfte, Taille, Haare und Gesicht variieren innerhalb jedes Volkes. Rust liefert die Proportionen und wählt den Schnitt je Epoche. Die Darstellung verändert weder Kollisionsradien noch Spielwerte. Fremde Spieler erhalten keine zusätzlichen Angaben über Boni. Soldaten verwenden weiterhin drei Grundvarianten.

Die Gewänder sind eigene Entwürfe. Ihre Zuordnung zu Spielepochen ist eine gestalterische Annäherung.

- Ägypter (III–IV) tragen helles, gefälteltes Leinen nach Anregung der [Plisseetunika im Museo Egizio](https://collezioni.museoegizio.it/en-GB/material/S_7932_04).
- Griechen (IV–V) tragen einen Überwurf mit Schulterverschlüssen. Die Anregung stammt aus [Ancient Greek Dress im Met](https://www.metmuseum.org/de/essays/ancient-greek-dress).
- Inka (VI–VII) tragen einen roten V-Ausschnitt und eine schmale gemusterte Borte. Die [Tunika im Met](https://www.metmuseum.org/art/collection/search/751901) war ein Rangzeichen. Die vereinfachte Arbeitstunika im Spiel ist eine freie Interpretation.

### Prüfung

Die Schrittlänge skaliert mit der Figur. Auf generierten Karten tastet der Browser die Dreiecke unter beiden Sohlen ab. Im Stand bleiben die Werte gespeichert. Der Test in `tests/gait.test.js` prüft unter anderem 1.505 Posen auf einer 768-m-Hochlandkarte mit Startwert 42. Am Fluss mit Brücke bleibt die bisherige Höhenführung aktiv.

In Chromium mit RTX 5070 Ti bei 1600 × 900 Pixeln erreichten 100 Bürger und 100 Speerträger bei 12, 38 und 78 m rund 60 FPS vor und nach der Änderung. Auch bei 18 % Steigung blieb das 95. Perzentil der Bildintervalle bei höchstens 16,8 ms. Diese isolierte Messung enthält weder Spielwelt noch HUD. Zum Nachstellen bei laufendem Server `node tools/bench-people.mjs eben` und `PEOPLE_HILL=1 node tools/bench-people.mjs hang` ausführen. Die Spielkamera wurde separat in einer Partie mit Ägyptern auf Titanisch bei 1920 × 1080 geprüft.

## Figuren in der Spielansicht

[Vorher links und überarbeitet rechts](bilder/figuren/vergleich317.jpg) zeigt dieselben drei Spielmodelle in einer Testszene, mit unverändertem Licht und Blickwinkel. Die Bilder stammen aus Chromium mit WebGL 2 bei 1500 × 950 Pixeln. Für den Vergleich bei laufendem Server `node tests/portrait.mjs detail` ausführen. Die Aufnahmen liegen in `build/people/detail`.

- Schulter, Taille, Arm, Knie, Wade und Schuh haben schmalere Querschnitte. Augen, Wangen, Kinn und Haaransatz sind am deutlichsten in der Nahansicht zu sehen.
- Im Stand verschiebt die Figur ihr Gewicht, atmet und schaut sich mit Pausen um. Die Einheitennummer versetzt die Bewegungen zeitlich. Hände folgen weiter dem Werkzeug. Beim Gehen überbrückt der Gang kurze Pausen der Positionsinterpolation.
- Eine gemeinsame Textur von 128 × 128 Pixeln enthält zwei Normalmaps. Rot und Grün beschreiben die Neigung der Webstruktur, Blau und Alpha die Struktur von Leder und Haut. Die Projektion im unverbogenen Modell folgt der Bewegung. Mipmaps reduzieren Flimmern in der Ferne.
- Auf generiertem Gelände folgen die Füße der Hangneigung. Feinere Gesichtsanimationen fehlen. Die Modelle erreichen noch keinen Fotorealismus.

Die Tests in `tests/person-motion.test.js`, `tests/rig-shoulder.test.js` und `tests/garment.test.js` prüfen Bewegungsablauf, Gelenke und Material. `tests/person-epochs-live.mjs` prüft die Epochenwechsel im Browser.

## Frühere Vergleichsaufnahmen

Die Aufnahmen zeigen den Browser-Renderer. In der Siedlung bleiben Kamera, Kriegsnebel und Spieloberfläche aktiv. Die drei Zoomstufen verwenden denselben Blickpunkt am Ufer und eine ACES-Belichtung von 1,15.

| Abstand zum Kameraziel | Vorher | Mit Gelenkmodell |
|---|---|---|
| 38 m | [Übersicht](bilder/flussufer/bank-wide.jpg) | [Übersicht](bilder/figuren/bank-wide.jpg) |
| 19,3 m | [Mittlere Distanz](bilder/flussufer/bank-mid.jpg) | [Mittlere Distanz](bilder/figuren/bank-mid.jpg) |
| 10,9 m | [Ufer](bilder/flussufer/shore.jpg) | [Ufer](bilder/figuren/shore.jpg) |

![Spielansicht am Fluss](bilder/figuren/shore.jpg)

## Bewegung und Materialien

Die folgenden Nahaufnahmen verwenden eine eigene Testszene mit seitlichem Licht. Links schlägt ein Bürger mit der Axt zu, in der Mitte arbeitet ein Bürger mit dem Hammer. Rechts stößt der Soldat mit seinem Speer zu.

![Werkzeuge und Speer im Einsatz](bilder/figuren/work.jpg)

[Stand](bilder/figuren/standing.jpg) · [Schritt](bilder/figuren/walk.jpg) · [Gesichter](bilder/figuren/faces.jpg)

Alle Figuren entstehen im Projekt aus eigenen Profilen und Flächen. [Anatomie](../web/anatomy.js) verwendet intern Millimeter und gibt Meter aus. Die Scheitelhöhe in der Grundpose liegt bei etwa 1,75 m. Ober- und Unterschenkel messen 43,5 und 38 cm. Der Schrittzyklus umfasst 1,36 m. Die [Beinbewegung](../web/gait.js) folgt der zurückgelegten Strecke. Die Position der Sohle bestimmt über Hüfte und Knie die mögliche Höhe des Beckens.

[Materialien](../web/garment.js) steuern Rauheit, Metallanteil und Gewebe pro Eckpunkt. [Kleidung und Werkzeuge](../web/people.js) teilen sich mit dem Körper ein animiertes Netz. Der Saum folgt beiden Oberschenkeln. Holz, Bergbau und Bauarbeiten verwenden Axt, Spitzhacke und Hammer. Die Auswahl folgt dem Arbeitsauftrag und der vom Server gemeldeten Ressource. Beim Einlagern und Gehen bleiben die Hände frei.

Die Nahstufe beginnt unter 18 m Abstand zur Figur und endet ab 21 m. Die Fernstufe beginnt über 56 m und endet bei 50 m. Im Sparmodus entfällt die Nahstufe und der Fernwechsel erfolgt bei 32 bzw. 28 m. [Das Gelenkmodell](../web/rig.js) behält beim Wechsel Skelett und Pose. Instanzen mit gleicher Ausstattung teilen die Geometrie. Höchstens zwölf ungenutzte Varianten bleiben im Speicher.

## Oberflächendetails

[web/garment.js](../web/garment.js) unterscheidet Haut, Haar, Leder und Metall anhand ihrer bestehenden Finish-Parameter und ergänzt im Fragment-Shader feine, prozedurale Oberflächenvariationen: Poren und leichte Hautflecken, Haarsträhnen, Ledernarben und gebürstete Metallspuren. Die Muster werden über die Pixelfußbreite (`fwidth`) ausgeblendet, sobald sie in der Ferne kleiner als ein Pixel wären; dadurch bleibt die Spielansicht ruhig und es entstehen keine zusätzlichen Texturen oder Speicherkosten. Die Textil- und Holzmaserung sowie Rauheit und Metallanteil bleiben unverändert.

![Vorher und mit Materialdetails in der Nahansicht](bilder/figuren/materialien-vergleich.jpg)

Die Gegenüberstellung zeigt dieselbe Figurengruppe vor und nach der Änderung (Chromium 161.0.8219.4, ANGLE/OpenGL ES 3.2, RTX 4090, 1500 × 950). Die aktualisierte Nahaufnahme steht unter [faces.jpg](bilder/figuren/faces.jpg), die Arbeits- und Gelenkaufnahmen unter [work.jpg](bilder/figuren/work.jpg), [standing.jpg](bilder/figuren/standing.jpg) und [walk.jpg](bilder/figuren/walk.jpg). [tests/garment.test.js](../tests/garment.test.js) prüft die unveränderten Finish-Parameter und die Shader-Injektion für alle vier Materialmasken. Die Aufnahmen lassen sich mit `PEOPLE_ANGLE=gl node tests/portrait.mjs detail` neu erzeugen. Die Änderung ist eine subtile Materialverbesserung; Anatomie, starre Schulter- und Gelenkansätze, feste Gesichts- und Fingerposen sowie der Werkzeugauftreffpunkt bleiben offen.

## Messung

[20 Figuren vorher](bilder/figuren/baseline.jpg) · [20 Figuren nachher](bilder/figuren/measured.jpg)

Vergleich mit a1cb7b6 unter Chromium 151.0.7922.34, Three.js r188, WebGL2 über ANGLE Vulkan auf einer RTX 5070 Ti. 1600 × 900 Pixel, zwölf Aufwärmbilder und 60 Messintervalle je Fall. Boden, Schatten und Hauptpass sind enthalten. Alle Figuren werden eingereicht, auch außerhalb des Bildausschnitts. Der Test mischt Bürger und Speerträger ohne zusätzliche Werkzeuge. Die Tabelle zeigt jeweils den alten und neuen Wert. Das 95. Perzentil erfasst den Abstand zwischen Browserbildern.

| Figuren | Abstand | FPS | P95 in ms | Zeichenaufrufe | Dreiecke |
|---:|---:|---:|---:|---:|---:|
| 1 | 12 m | 52,2 → 59 | 16,8 → 16,8 | 19 → 3 | 4.178 → 44.642 |
| 1 | 38 m | 57,1 → 60 | 16,8 → 16,7 | 19 → 3 | 4.178 → 4.762 |
| 1 | 78 m | 60 → 60 | 16,7 → 16,8 | 19 → 3 | 4.178 → 2.114 |
| 20 | 12 m | 60 → 60 | 16,7 → 16,7 | 401 → 41 | 103.410 → 1.046.754 |
| 20 | 38 m | 60 → 60 | 16,7 → 16,8 | 401 → 41 | 103.410 → 112.530 |
| 20 | 78 m | 60 → 60 | 16,8 → 16,8 | 401 → 41 | 103.410 → 52.946 |
| 200 | 12 m | 43,4 → 60 | 50,1 → 16,8 | 4.001 → 401 | 1.034.370 → 10.472.514 |
| 200 | 38 m | 60 → 60 | 16,7 → 16,7 | 4.001 → 401 | 1.034.370 → 1.125.570 |
| 200 | 78 m | 60 → 60 | 16,8 → 16,8 | 4.001 → 401 | 1.034.370 → 529.586 |

Die Nahansicht kostet rund zehnmal so viele Dreiecke wie vorher. In der Fernansicht sinkt die Zahl auf etwa die Hälfte. Die Bildrate ist bei 60 Hz begrenzt. Kurze Einzelmessungen erlauben keine Aussage über dauerhaft stabile Bildraten mit Landschaft, Simulation und großen Armeen. Für eine definierte Mittelklasse-Grafikkarte fehlt noch ein belastbares Ergebnis.

### Wiederholung am 29.12.2026 auf RTX 4090

Auf `main` (`2e94d54`), Chromium 161.0.8219.4, Three.js r188, ANGLE/OpenGL ES 3.2 auf NVIDIA RTX 4090, Treiber 620.85.02, 1600 × 900, Exposure 1,15, zwölf Aufwärmbilder und 60 Intervalle je Fall. Der vollständige Bericht mit den Einzelintervallen steht in [figuren-4090-gl.json](bench/figuren-4090-gl.json). Der Lauf verwendete `PEOPLE_ANGLE=gl`; ein paralleler Versuch mit erzwungenem Vulkan verlor im Aufbau den WebGL-Kontext und ist kein gültiger Messwert. Alle neun Fälle blieben im 60-Hz-Bildtakt, einschließlich 200 Figuren in der Nahstufe.

| Figuren | Abstand | FPS | P95 in ms | Zeichenaufrufe | Dreiecke |
|---:|---:|---:|---:|---:|---:|
| 1 | 12 m | 60,01 | 16,70 | 3 | 44.642 |
| 1 | 38 m | 60,01 | 16,70 | 3 | 4.762 |
| 1 | 78 m | 60,00 | 16,70 | 3 | 2.114 |
| 20 | 12 m | 60,00 | 16,70 | 41 | 1.046.754 |
| 20 | 38 m | 60,00 | 16,70 | 41 | 112.530 |
| 20 | 78 m | 60,00 | 16,70 | 41 | 52.946 |
| 200 | 12 m | 60,00 | 16,70 | 401 | 10.472.514 |
| 200 | 38 m | 60,00 | 16,70 | 401 | 1.125.570 |
| 200 | 78 m | 60,01 | 16,80 | 401 | 529.586 |

Die lokalen Aufnahmen liegen unter `build/people/main-4090/people-12.png`, `people-38.png` und `people-78.png`; der Lauf prüft zusätzlich den Wechsel der Detailstufen und die gemeinsame Geometrie der Instanzen. Die Messung belegt die Kosten der vorhandenen Figuren, nicht ihre fotorealistische Abnahme.

## Reproduktion

Nach dem Start mit Docker Compose und Installation der Entwicklungsabhängigkeiten im Projektordner ausführen. Für den Lasttest wird Hardware-WebGL benötigt. Über CHROMIUM_PATH kann ein vollständiger Chromium-Browser ausgewählt werden. GPU_ICD legt für den Lasttest die Vulkan-Treiberdatei fest.

```sh
npm test
node tools/bench-people.mjs measured
PEOPLE_ANGLE=gl GPU_ICD=/usr/share/vulkan/icd.d/nvidia_icd.json node tools/bench-people.mjs main-4090
node tests/portrait.mjs tools
GPU=1 node tests/terrain.mjs measured
```

Die Messdaten und Bilder liegen lokal in `build/people` und `build/terrain`. Die Tests prüfen unter anderem beide Fußkontakte, Gewichte, Treffer mit dem Auswahlstrahl und das Freigeben ungenutzter Geometrie.

## Schultergewichtung

[web/rig.js](../web/rig.js) erkennt die beiden Oberarm-Bones an der Figurenstruktur und mischt die oberen Rumpf-Eckpunkte nahe den Schultern mit bis zu 38 % auf den passenden Oberarm. Kopf, Helm und Kopfbedeckungen oberhalb von 1,5 m bleiben vollständig am Rumpf; die untere Saum-Blendung zu den Beinen und alle übrigen Gewichte bleiben unverändert. Dadurch folgt der Schulteransatz beim Heben und Schwingen der Arme weicher, ohne den Brustkorb oder die Kopfbedeckung mitzuziehen.

![Schulteransatz vorher und mit Gewichtung](bilder/figuren/schulter-vergleich.jpg)

Die Gegenüberstellung zeigt dieselbe Arbeitspose bei je 1340 × 450 Pixeln pro Panel (Chromium 161.0.8219.4, ANGLE/OpenGL ES 3.2, RTX 4090). [tests/rig-shoulder.test.js](../tests/rig-shoulder.test.js) prüft für Bürger, Speerträger, Marine und Priester normalisierte Gewichte, die Lage der Schulter-Blendpunkte, ungebundene Kopfbedeckungen und die Bewegung eines Schulterpunkts bei gleichbleibendem Brustkorb. `PEOPLE_ANGLE=gl node tests/portrait.mjs shoulder-merged` erzeugt die Aufnahme.

## Ellenbogen der Bürger und Soldaten

![Arbeitspose vor und nach der Anpassung der Ellenbogen](bilder/figuren/ellenbogen.jpg)

Oben der Stand 6ac9cae, unten die überarbeitete Arbeitspose. Die beiden offenen Ränder treffen sich jetzt am Gelenk. Der Unterarm übernimmt dort die Breite der jeweiligen Körperform. Beim Erzeugen des Modells verteilt [rig.js](../web/rig.js) die Gewichte über jeweils 6,5 cm oberhalb und unterhalb des Drehpunkts. [Der Gelenktest](../tests/rig-shoulder.test.js) vergleicht beide Ränder nach der Verformung bei sechs Körperformen, zwei Armen, drei Detailstufen und vier Beugewinkeln. Die maximale zulässige Lücke beträgt 0,000001 Modelleinheiten. Bei starker Beugung kann der Querschnitt schmaler werden. Die Finger bleiben starr.

Beide Ausschnitte stammen aus `work.png` von `node tests/portrait.mjs` bei 1500 × 950. Messung mit `node tools/bench-people.mjs` bei 1600 × 900 und Belichtung 1,15, jeweils mit `PEOPLE_ANGLE=gl` und dem NVIDIA-Treiber. Ryzen 9 9900X3D, RTX 4090, Chromium 161.0.8219.4, ANGLE/OpenGL ES 3.2, Three.js r188, lokaler Rust-Server. Nach zwölf Aufwärmbildern wurden 60 Bildintervalle pro Fall gemessen.

| Figuren | FPS vorher bei 12 / 38 / 78 m | FPS danach bei 12 / 38 / 78 m |
| ---: | --- | --- |
| 1 | 60,01 / 60,01 / 60,01 | 60,01 / 60,01 / 60,01 |
| 20 | 60,00 / 59,99 / 60,01 | 60,01 / 60,00 / 60,01 |
| 200 | 60,01 / 59,99 / 60,00 | 60,01 / 60,01 / 60,00 |

Das 95. Perzentil lag in allen Fällen zwischen 16,7 und 16,8 ms. Dreieckszahlen und Zeichenaufrufe blieben gleich. Am Bildratenlimit lässt sich daraus keine Aussage über freie GPU-Kapazität ableiten.

## Hände und Werkzeuggriff

Bei Axt, Spitzhacke und Hammer umschließen vier Finger den ovalen Holzstiel. Der Daumen liegt gegenüber. Die Lederbänder folgen der Verjüngung des Stiels von 46 × 40 auf 34 × 32 mm. Handballen und Finger haben geschlossene Enden. Die Nahaufnahmen zeigen den Unterarm aus drei Richtungen in Ruhe und mit Axt bei identischem Licht und gleicher Kameraposition.

| Vorher (06afde4) | Neuer Griff |
|---|---|
| ![Bisherige Hand](bilder/figuren/haende-vorher.jpg) | ![Hand mit gegenüberliegendem Daumen](bilder/figuren/haende-nachher.jpg) |

[20 Figuren aus 12 m mit allen drei Werkzeugen](bilder/figuren/werkzeuge-12m.jpg)

Der Geometrietest misst für Handballen und jeden Finger den kleinsten radialen Abstand der Eckpunkte zum elliptischen Stiel. Die Toleranz beträgt −0,1 bis +0,8 mm. Innerhalb der Dreiecke erlauben die Stichproben bis zu 1,1 mm Überschneidung. Der Bewegungstest prüft 288 Kombinationen aus Werkzeug, Körpervariante, Animationszeit und Kamerawechsel (4 → 38 → 78 → 4 m).

### Messung mit Werkzeugen

200 Figuren, je zur Hälfte Bürger und Soldaten, 1600 × 900, Chromium 161, RTX 5070 Ti, ANGLE/Vulkan. Je 12 Aufwärmbilder und 60 Messbilder. Beide Durchläufe erreichten rund 60 FPS bei 16,7 ms p95 und 401 Zeichenaufrufen in jeder Entfernung. Der Test misst die Bildfolge einer isolierten Gruppe ohne Siedlung. Die Puffergröße zählt die gemeinsam genutzten Vertex- und Indexpuffer sichtbarer Skelettmodelle je einmal und schließt Texturen und Treiberkosten aus.

| Abstand | Dreiecke vorher → nachher | Puffer in Byte vorher → nachher |
|---|---:|---:|
| 12 m | 11.784.274 → 11.872.274 | 12.591.792 → 12.647.448 |
| 38 m | 1.617.794 unverändert | 1.851.600 unverändert |
| 78 m | 747.962 unverändert | 852.552 unverändert |

Mit laufendem Server und gesetzter EARTH_URL unter Linux reproduzieren. Der GL-Versuch fiel auf Software zurück, die andere Vulkan-Konfiguration mit VulkanFromANGLE verlor beim Start den Kontext. Die Tabelle verwendet ausschließlich die erfolgreichen Läufe mit den folgenden Einstellungen.

```sh
node --test tests/anatomy.test.js tests/tool-grip.test.js
node tests/hand-detail.mjs hands
GPU=1 NO_COMPOSITOR=1 GPU_ICD=/usr/share/vulkan/icd.d/nvidia_icd.json PEOPLE_ANGLE=vulkan PEOPLE_TOOLS=1 node tools/bench-people.mjs tools
```

## Offene Bildarbeit

Die Nahaufnahme zeigt weiterhin starre Schultern, glatte Haut, vereinfachte Haarflächen und sichtbare Gelenkansätze. Die Hand wechselt zwischen festen Griffen. Einzelne Finger und Mimik sind noch nicht animiert. Werkzeuge folgen der Hand, der Auftreffpunkt hängt noch nicht von der Oberfläche des jeweiligen Ziels ab. Die endgültige visuelle Abnahme für [#93](https://github.com/flathack/Dawn-to-Orbit/issues/93) steht aus.

## Integrierte AMD-Grafik und Bildaufnahme

Bei [#39](https://github.com/flathack/Dawn-to-Orbit/issues/39) trat auf dem Ryzen 7 7800X3D mit RADV und ANGLE Vulkan 1.4.363 ein reproduzierbarer Kontextverlust nach dem ersten Aufruf von `canvas.toDataURL()` auf. Betroffen waren sowohl die alten als auch die neuen Figuren. Auch mit deaktiviertem GPU-Compositing brach der Test ab. Ohne Bildauslese liefen alle neun Fälle durch.

Der Test speichert jetzt über Playwright einen Browser-Screenshot nach der Messung. Damit liefen alle neun Fälle auf AMD und NVIDIA mit GPU-Compositing durch. Auch die sechs Spielansichten aus `tests/terrain.mjs` ließen sich auf AMD mit den dortigen Chromium-Optionen aufnehmen. Der Befund betrifft das Testwerkzeug. Die Ursache im Browser oder Treiber ist ungeklärt.

Beim Kontrolllauf mit 200 Figuren bei 12, 38 und 78 m erreichte die integrierte Grafik 18,9 / 50 / 60 FPS und die RTX 5070 Ti 57,1 / 60 / 60 FPS. Die Nahstufe ist auf der integrierten Grafik für diese Last zu teuer.

Mit `LITE=1` erreichte der AMD-Test bei 1040 × 585 internen Pixeln und 200 Figuren 60 / 59 / 60 FPS. Im Spiel aktiviert [der Parameter lite](http://127.0.0.1:8080/?lite) die reduzierten Einstellungen. Die Messung gilt ausschließlich für die isolierte Figurenszene.

### Wiederholung auf dem Ryzen 9 9900X3D (#94)

Am 29.12.2026 lief der Docker-Stand `a63ac52` mit Rust/WASM-Spielkern und Three.js unter Linux. Die integrierte GPU meldete sich als RAPHAEL_MENDOCINO (PCI 16:00.0, Mesa 26.3.3, Vulkan 1.4.363). Chromium 161.0.8219.4 lief ohne Fenster bei 1600 × 900. Der [Messbericht](bench/radv-94.json) enthält je Prozess die Startoptionen, den WebGL-Renderer, den ANGLE-Pfad und die von Chromium nach der Messung gemeldeten Funktionszustände. Die Werte in `results` sind Anzahl, Abstand, FPS und p95 in Millisekunden.

Für die zwölf kurzen Läufe zeichnete jeder neue Prozess erst 20 Figuren bei 12 m und dann bei 38 m. Je Konfiguration wurden Browser-Screenshot und das frühere `toDataURL()` getrennt geprüft, jeweils mit und ohne `--disable-gpu-compositing`.

| ANGLE und Optionen im Figurentest | GPU-Compositing laut Chromium | WebGL | Erfolgreiche Folgen |
|---|---|---|---:|
| Vulkan über RADV, nur Backend gewählt | enabled | enabled | 4/4 |
| OpenGL über radeonsi, nur Backend gewählt | enabled | enabled | 4/4 |
| Vulkan über RADV mit VulkanFromANGLE und deaktivierter Vulkan-Oberfläche | disabled_software | enabled_readback | 4/4 |

Das Compositing-Flag allein änderte die gemeldeten Zustände in keiner der drei Reihen. Die dritte Reihe ändert zusätzlich den Präsentationspfad. Ein isolierter Effekt des Compositings lässt sich daraus nicht ableiten. Die WebGL-Ausgabe blieb auf der AMD-GPU. Der Test der Flusssiedlung nutzte die Playwright Headless Shell mit ihren bisherigen Optionen. Alle sechs Ansichten einschließlich Ufer und Brücke wurden mit geladenem WASM-Modul aufgenommen.

Der frühere Fehler auf dem 7800X3D trat hier in zwei Durchgängen nicht auf. Es gab weder WebGL-Verlustereignisse noch Meldungen zu `VK_ERROR_DEVICE_LOST` oder einem unerwarteten Ende des GPU-Prozesses im Chromium-Protokoll. Ein fehlender Protokolleintrag schließt Treiberfehler nicht aus. Die Kontrollprüfung in `tests/context.mjs` löst gezielt einen WebGL-Verlust aus. Auch nach erfolgreicher Wiederherstellung verwirft die Messung diesen Lauf.

| Figuren | 12 m FPS / p95 ms | 38 m FPS / p95 ms | 78 m FPS / p95 ms |
|---:|---:|---:|---:|
| 1 | 60,0 / 16,7 | 60,0 / 16,7 | 60,0 / 16,7 |
| 20 | 60,0 / 16,7 | 60,0 / 16,7 | 60,0 / 16,7 |
| 200 | 20,5 / 50,1 | 59,0 / 16,8 | 60,0 / 16,7 |

Die Zahlen stammen aus dem zweiten vollständigen Durchgang mit zwölf Aufwärmbildern und 60 gemessenen Intervallen je Fall. Bei 200 Figuren in Nahsicht bleibt Lite sinnvoll. Für normale Messungen bleiben die Browser-Screenshots voreingestellt. Aus den Headless-Läufen ergibt sich keine Empfehlung für geänderte Desktop-Startoptionen. Die Messung gilt für die aktuelle Figurenszene. Der geplante wgpu-Renderer und die neuen Figuren aus #93 sind noch offen.

Zur Wiederholung nach dem Start des Containers PCI-Adresse und Mesa-Pfade an die lokale GPU anpassen. In `build/radv.json` stehen die Ergebnisse einschließlich fehlgeschlagener Fälle. Bei einem Fehler endet das Skript mit einem Fehlerstatus.

```sh
VK_DRIVER_FILES=/usr/share/vulkan/icd.d/radeon_icd.json \
  __EGL_VENDOR_LIBRARY_FILENAMES=/usr/share/glvnd/egl_vendor.d/50_mesa.json \
  DRI_PRIME=pci-0000_16_00_0 node tools/bench-radv.mjs
node tests/context.mjs
```

### Gegenprobe auf dem Ryzen 7 7800X3D (#133)

Die [Messreihen](bench/radv-133.json) vom 29.12.2026 verwenden den Docker-Spielstand aus Commit 170ed4c und die Messwerkzeuge aus #131. Getestet wurde die integrierte Radeon 610M unter CachyOS mit Mesa 26.3.3, Vulkan 1.4.363 und 1600 × 900 Pixeln. Je Browser gab es zwölf kurze Folgen, eine vollständige Figurenmessung und einen Rundgang mit sechs Ansichten. Die drei vollständigen Diagnoseaufrufe endeten wegen fehlerhafter Varianten mit Fehlerstatus.

| Browser | Kurze Folgen bestanden | Fehler beim Erstellen | WebGL-Verluste | GPU-Prozess beendet | Siedlung |
| --- | ---: | ---: | ---: | ---: | --- |
| Chrome for Testing 151.0.7922.34 | 3/12 | 0 | 8 | 7 | 6/6 |
| Chrome for Testing 161.0.8219.4 | 3/12 | 2 | 5 | 7 | 6/6 |
| Headless Shell 161.0.8219.4 | 2/12 | 3 | 6 | 9 | Abbruch bei der ersten Ansicht |

Die Fehlerzahlen beziehen sich jeweils auf alle 14 Prozesse und können sich überschneiden. Chromium meldete bei allen angeforderten OpenGL-Folgen über CDP SwiftShader. Diese Ergebnisse zählen auch dann nicht, wenn der WebGL-Kontext selbst eine Radeon meldet. Kein Lauf enthielt die Meldung `VK_ERROR_DEVICE_LOST`. Das schließt einen Treiberfehler nicht aus. Alle drei Varianten bestanden beide kurzen Screenshot-Folgen mit VulkanFromANGLE. Keine der drei bestand die direkte Canvas-Auslese mit dieser Konfiguration. Die einzelnen Durchgänge belegen keine allgemeine Ursache.

Alle drei vollständigen Figurenmessungen lieferten neun gültige Fälle. Bei 200 Figuren ergeben sich folgende FPS und p95-Bildintervalle in Millisekunden. Die Werte gelten für die Figurenszene ohne Spielwelt und Oberfläche.

| Browser | 12 m | 38 m | 78 m |
| --- | ---: | ---: | ---: |
| 151 | 19,57 / 66,7 | 55,39 / 33,3 | 59,01 / 16,7 |
| 161 | 20,34 / 50,1 | 56,25 / 33,3 | 60,01 / 16,7 |
| 161 Shell | 20,93 / 50,1 | 60 / 16,7 | 60 / 16,8 |

Für einen gezielten Kontrolllauf mit dem vollständigen Chromium und Browser-Screenshots die PCI-Adresse an die lokale Radeon anpassen. Dieser Modus nutzt VulkanFromANGLE und deaktiviert die Vulkan-Oberfläche für alle drei Prozesse. Er schreibt separat nach `build/radv-control.json`. Die vollständige Diagnose ohne `--control` bleibt unverändert verfügbar. Ohne `CHROMIUM_PATH` verwendet Playwright seine Headless Shell. Für ältere Builds den Pfad zur gewünschten ausführbaren Datei explizit setzen.

```sh
export CHROMIUM_PATH="$(node -p "require('playwright').chromium.executablePath()")"
VK_DRIVER_FILES=/usr/share/vulkan/icd.d/radeon_icd.json \
  __EGL_VENDOR_LIBRARY_FILENAMES=/usr/share/glvnd/egl_vendor.d/50_mesa.json \
  DRI_PRIME=pci-0000_7a_00_0 node tools/bench-radv.mjs --control
```

Der Kontrolllauf mit dem vollständigen Chromium 161 bestand alle drei Prozesse ohne gemeldeten Kontextverlust. Die zusätzliche Messung mit 200 Figuren bei 12 m ergab 20,69 FPS. Das 30-FPS-Ziel wird in dieser Nahansicht weiterhin verfehlt.
