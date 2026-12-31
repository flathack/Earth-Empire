# Rotwild und Fleischtransport

Pro Startplatz weidet auf Fluss und Ebene ein Rothirsch. Bürger auswählen und mit der rechten Maustaste auf den Hirsch klicken. In gemischten Gruppen jagen nur die Bürger. Reine Militärgruppen greifen das Tier an. Am Kadaver zeigen die Vorratsanzeige und ein Countdown die verbleibende Nahrung und Zeit an.

[Hirsch am Waldrand](bilder/jagd/near.jpg) · [Nach der ersten Lieferung](bilder/jagd/delivery.jpg)

## Maßstab und Gangart

[Im Stand mit vier Bürgern](bilder/jagd/massstab.jpg) · [Im Schritt](bilder/jagd/schritt.jpg) · [Strategieansicht](bilder/jagd/uebersicht.jpg)

Der Rücken des stehenden Hirsches erreicht etwa 1,16 m, das Geweih bis zu 2,08 m. Die Vergleichsfiguren messen rund 1,65 bis 1,84 m. Der Körper behält seine bisherige Größe. Im [Modellkatalog](modelle/umwelt.md) werden die Punkte des stehenden und des liegenden Tiers nach der Drehung aller Gelenke vermessen. Dadurch misst die Seitenlage 0,86 m statt der früher aus gedrehten Begrenzungsboxen geschätzten 1,15 m.

Der [Renderer](../web/deer.js) legt die vier Hufe nacheinander auf. Ein vollständiger Zyklus entspricht 0,60 m zurückgelegter Strecke. Während der Standphase gleicht das Bein die Vorwärtsbewegung aus. Die Geländeabfrage erfolgt für jeden Huf einzeln. Kopf und Ohren bewegen sich beim Äsen weiter. Beim Sprung in einer Wiederholung beginnt die Bewegung an der neuen Position.

[Automatische Tests](../tests/deer-model.test.js) prüfen die Bodenhöhe, das Aufsetzen im gleichmäßigen geraden Schritt bei beiden Spielgeschwindigkeiten, den Stillstand bei wiederholter Anzeige desselben Zeitpunkts und Positionssprünge. Kurven und sehr steiles Gelände sind damit nicht vollständig geprüft. Die Gangart ist eine gestalterische Entscheidung. Route, Tempo, Jagd und Ertrag bleiben unverändert.

Mit `SCALE_STAG=1 EARTH_URL=http://127.0.0.1:8081 node tests/settlement-scale.mjs` im Docker-Test nachstellen. Der Test spielt die Schritte der Rust-Weideroute im Renderer ab und prüft das Abheben aller vier Hufe sowie mindestens drei Bodenkontakte pro untersuchtem Bild im gleichmäßigen Schritt. Die kleine Vergleichsszene erreichte in Chromium 151 mit Vulkan auf einer RTX 5070 Ti bei 1920 × 1080 über je 60 Bildintervalle 59 bis 60 FPS. Bei parallelen Tests waren es zeitweise 24 bis 26 FPS.

## Fallbewegung

Bei einem sichtbaren Treffer knickt das Rotwild aus seiner letzten Haltung ein und rollt auf die Seite. Die Bewegung dauert neun Simulationstakte, bei einfachem Tempo 0,9 Sekunden. Sie folgt der Spielzeit und hält bei pausierter Wiedergabe an. Wer das Tier erst nach dem Treffer sieht, nach einem Zeitsprung zurückkehrt oder die Partie neu lädt, sieht es bereits liegen. Ertrag, Zeitpunkt der Ernte und Speicherformat bleiben unverändert.

| Treffer | Nach 0,4 s |
| --- | --- |
| ![Letzter Schritt](bilder/jagd/fall-0.jpg) | ![Einknicken](bilder/jagd/fall-4.jpg) |
| **Nach 0,6 s** | **Nach 0,9 s** |
| ![Drehung auf die Flanke](bilder/jagd/fall-6.jpg) | ![Seitenlage](bilder/jagd/fall-9.jpg) |

- `node --test tests/deer-model.test.js` prüft den Kontakt mit ebenem Boden beim Fallen aus Stand, Äsen und Schritt. Am Hang gilt während der Drehung die Bodenhöhe am Modellursprung. Dadurch können Körperteile in steiles Gelände ragen.
- `SCALE_STAG=1 node tests/settlement-scale.mjs` prüft die Bildfolge, Pause, Zeitsprung, Sichtverlust und zurückgesetzte Ansicht. Die Vergleichsszene erreichte in Chromium 151 mit Vulkan auf einer RTX 5070 Ti bei 1920 × 1080 aus 25 und 8 m Entfernung 60 und 61 FPS über jeweils 60 Bildintervalle. Gemessen wurde vor dem Treffer.
- `node tests/hunt.mjs` prüft die Drehung und Endlage während einer echten Jagd gegen den Docker-Server. Bei 1280 × 800 wurden 17 Zwischenbilder erfasst. Nach der ersten Lieferung waren 1.240 Nahrung im Lager. Für beide Browserprüfungen gibt `EARTH_URL` die Serveradresse an.

## Quellen und Grenzen

Das Grundspielhandbuch beschreibt auf S. 70 und 82 Jagd, Zerlegen, Verderb und Fleischverlust durch Militär. In beiden lokalen Regelprofilen hat Objekt 261 zwölf Trefferpunkte und 120 Nahrung. Der [lokale Prüfer](../tools/check-deer.mjs) benötigt den privaten Archivleser in `local/recherche` und die installierte Gold Edition. Er überprüft außerdem den Geschwindigkeitswert 0,6.

Die [Rust-Regeln](../crates/earth-sim/src/hunting.rs) interpretieren den Wert versuchsweise als 0,6 m/s. Die kurze Weidestrecke, zwölf Meter Abstand zum Zentrum, 120 Spielsekunden Haltbarkeit und 24 verbleibende Nahrung nach mindestens einem militärischen Treffer sind vorläufige Szenariowerte. Kontrollierte Vergleichspartien in der Gold Edition stehen aus. Das eigene Modell ist auf die Strategieansicht ausgelegt. In der Nahansicht fehlt feine Fellstruktur.

## Waffenreichweite

In neuen Partien schießen Bürger aus 2 Metern Entfernung zum Zielrand. Mit [Bürgerreichweite](zivilisationen.md#bürgerreichweite) sind es 2,7 Meter. Das Zerlegen beginnt erst in Arbeitsdistanz von 0,7 Metern. Bei alten Spielständen mit Geschossversion 1 oder ohne Geschossversion gelten weiterhin 0,7 Meter für die Jagd.

## Messung

Ein Bürger (ID 3) erhält bei Tick 0 den Jagdauftrag ohne Zivilisationsboni mit Geschossversion 2. Beide Profile ergeben bei 10 Hz dieselben Werte. Die Ebene verwendet Seed 42. Geliefert ist der Zuwachs im Lager ohne Startbestand.

| Karte | Erlegt bei Tick | Lager nach 60 s | Getragen | Am Tier | Lager nach 300 s |
| --- | ---: | ---: | ---: | ---: | ---: |
| Fluss | 39 | 90 | 3 | 27 | 120 |
| Ebene | 19 | 90 | 10 | 20 | 120 |

Bei 300 Sekunden sind die Restmengen null. Der Test vergleicht durchgehende Simulation, Laden mit Fleisch im Gepäck und Replay per Prüfsumme. Neue Partien setzen `hunting: 1`. Frühere Spielstände behalten ihre ursprünglichen Objekte und erhalten kein Wild nachträglich. Tiere und Kadaver verschwinden außerhalb der Sicht. Ihre negativen IDs lassen die Reihenfolge der bestehenden Gebäude und Rekruten unverändert.

```sh
npm run build:kernel
node --test tests/hunting.test.js
docker compose up -d --build --wait
node tests/hunt.mjs
```

Der Chromium-Test mit Vulkan bei 1280 × 800 auf einer RTX 5070 Ti zeigte nach der ersten Lieferung von vier Bürgern 1240 Nahrung. Über 1,5 Sekunden wurden rund 60 Animationsaufrufe pro Sekunde gemessen. Diese kurze Stichprobe misst weder die GPU-Zeit noch die Leistung einer großen Schlacht.
