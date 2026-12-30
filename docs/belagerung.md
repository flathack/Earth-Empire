# Belagerungswerkstatt

In einer neuen freien Partie in Epoche IV, V oder VI Bürger auswählen und die **Belagerungswerkstatt** für 275 Holz auf freiem Land platzieren. Die Vorschau und der Server verwenden die Weltkoordinaten ohne Raster. Die Werkstatt hat 1.250 Grund-LP und benötigt 110 Arbeitstakte. Mehrere Bürger können gleichzeitig bauen.

In der fertigen Werkstatt einen Rammbock ausbilden, anschließend das Gerät auswählen und ein gegnerisches Gebäude rechts anklicken. Einheiten und andere Rammböcke sind keine gültigen Ziele. Beim Angriff misst die Simulation die Entfernung bis zum Rand des Ziels. Der Balken trifft direkt. Pfeile der einfachen Bogenschützen wirken gegen die Zielfamilie 30 mit zehn Prozent des Grundschadens. Die Waffengattung, Rüstung und Moral fließen zusätzlich in die Berechnung ein.

| Gerät | Ab Epoche | Holz | Gold | Ausbildung | LP | Angriff | Reichweite |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Rammbock](bilder/belagerung/EE-close.jpg) | IV | 80 | 80 | 8 s | 275 | 125 | 0,7 m |
| [Schwerer Rammbock](bilder/belagerung/AoC-close.jpg) | VI | 80 | 80 | 8 s | 325 | 200 | 1,1 m |
| [Katapult](bilder/belagerung/catapult-close.jpg) | IV | 150 | 150 | 10 s | 160 | 85 | 7 m |
| [Tribok](bilder/belagerung/trebuchet-close.jpg) | VI | 150 | 150 | 11 s | 215 | 150 | 8 m |
| [Steinwerfer](bilder/belagerung/stone-thrower-close.jpg) | IV | 160 | 160 | 10 s | 180 | 65 | 5 m |
| [Balliste](bilder/belagerung/ballista-close.jpg) | VI | 160 | 160 | 10 s | 200 | 75 | 6 m |

Wer vor VI startet, bezahlt in VI einmalig 50 Holz und 50 Gold für den Wechsel. Nach 120 Takten wechseln vorhandene Geräte, Passagiere und ausstehende Bestellungen zur schweren Variante. Der relative Gesundheitszustand und [gekaufte Ränge](attribute.md#berittene-bogenschützen-und-rammböcke) bleiben erhalten. Bei einem Start in VI ist die schwere Variante bereits verfügbar. Jeder Rammbock belegt einen Bevölkerungs- und einen Transportplatz.

## Wurfmaschinen

Wer in IV oder V anfängt, kann in VI das Katapult für je 70 Holz und Gold in 16 Sekunden zum Tribok aufwerten. Beim Steinwerfer kostet der Wechsel zur Balliste je 80 Holz und Gold und dauert 15 Sekunden. Bei einem Start in VI stehen beide Nachfolger direkt bereit. Ein bereits bezahlter Auftrag behält seine ursprüngliche Dauer. Alle vier Geräte brauchen je einen Bevölkerungsplatz und zwei Transportplätze.

Ein Gerät auswählen und ein feindliches Gebäude oder eine gegnerische Truppe rechts anklicken. Ein Katapult trifft eine Mauer für 298 LP, ein Tribok für 525 LP. Gegen gewöhnliche Gebäude beträgt der Faktor 1,5, gegen Türme 3 und gegen Mauern und Tore 3,5. Steinwerfer und Balliste haben diesen Bonus nicht.

Die lokalen Kampfwerte in EE und AoC ordnen die Objekte 104 und 105 der Angriffsklasse 6 zu, die Objekte 14 und 144 der Klasse 10. Alle vier verwenden Geschoss 710. Der Spielserver speichert Zielpunkt und Angriffsstufe beim Abschuss. Der Stein fliegt mit vorläufig 2 m je Takt. Ein Ziel kann ausweichen. Feindliche Nachbarn erhalten bis 1,5 m vom Rand ihrer Standfläche halben Schaden. Eigene Einheiten bleiben verschont. Flugtempo, Radius, Fahrt und Nachladezeit sind noch im laufenden Referenzspiel zu überprüfen. Auf Gefällen kann der sichtbare Abschusspunkt vom Wurfarm abweichen.

## Abgleich und Grenzen

Die lokale Gold Edition liefert in beiden Profilen die Werkstatt 63, Geräte 102 und 287, die Aufwertung 737, Angriffsklasse 19 und Verbesserungsprofil 12. Der [Rust-Kern](../crates/earth-sim/src/siege.rs) verwendet den beschleunigten Spieltakt. Auf eine Mauer mit 450 LP entfallen ohne Reparatur vier beziehungsweise drei Treffer im Abstand von acht Takten. Die Zeitwerte, 0,25 m Fahrt je Takt und die Sicht gemäß Flussregeln sind noch im laufenden Original abzugleichen.

Neue freie Partien nutzen `siege` in Version 2. Version 1 behält das Angebot mit zwei Rammböcken. Ältere Spielstände und Kapitel bleiben unverändert. Ab VII endet die Ausbildung von Rammböcken. Die Werkstatt ist dort vorläufig nicht neu baubar, weil spätere Geschützlinien noch fehlen (#253). Vorhandene Geräte bleiben steuerbar. Bedienmannschaften und eigene Zerstörungseffekte sind offen (#254).

## Reproduzieren

Nach `npm run build:kernel` prüfen `node --test tests/ram.test.js tests/launchers.test.js tests/launcher-*.test.js tests/ram-model.test.js tests/siege-workshop.test.js` beide Profile. Die Versuche umfassen Mauern, Tore, Türme, Aufwertungen, Erstattungen und Spielstände. Der lokale Abgleich mit `node tools/check-damage.mjs` vergleicht 2.940 beziehungsweise 3.050 Angriffs- und Zielpaare mit den privaten Tabellen. Der [Katalogtest](regelkatalog.md) prüft zusätzlich die Typwechsel.

`node tests/ram-live.mjs` startet gegen Docker zwei Chromium-Clients je Partie. Die erste Seite lädt während der Ausbildung neu. Die zweite Seite baut eine Mauer. Nach deren Zerstörung zoomt die erste Seite auf die Werkstatt und zählt drei Sekunden lang die Renderaufrufe. Unter Linux mit Chromium 151, Vulkan, RTX 5070 Ti und Ryzen 7 7800X3D bei 1920 × 1080 ergaben sich 58,7 Aufrufe/s in [EE](bilder/belagerung/EE-strike.jpg) und 60,0 in [AoC](bilder/belagerung/AoC-strike.jpg). Die beiden kleinen Szenen geben keine Auskunft über große Schlachten. Die Spielstände bei Takt 262 und 250 stimmten mit den jeweiligen Replays überein.

Mit `node tests/ram-live.mjs --launchers` fahren die vier Geräte vor dem Schuss auf freie Fläche. In vier weiteren Zwei-Client-Partien auf derselben Hardware ergaben sich bei 1920 × 1080 für Katapult, Tribok, Steinwerfer und Balliste 51,3 / 40,6 / 60,0 / 57,8 Renderaufrufe pro Sekunde. Parallel liefen zeitweise weitere Tests. Die Mauer fiel nach 2 / 1 / 7 / 6 Treffern. Alle vier Serverstände stimmten bei Takt 289 / 280 / 414 / 359 mit dem Replay überein. Die Aufnahmen zeigen den aktuellen Entwicklungsstand. Vor allem die Figuren und Gebäudeflächen erreichen das angestrebte realistische Aussehen noch nicht.

## Geschützlinien ab VII

Die Techniklinks der Werkstatt und die Typwechsel der beiden lokalen Editionen liefern folgende Kandidaten für #253. Freischaltungen, Endepochen und mögliche Sonderfälle müssen vor der Umsetzung geprüft werden.

| Linie | Erster Eintrag | Spätere Einträge |
| --- | --- | --- |
| Belagerung | VII Basilisk | IX Serpentine, X Haubitze, XIII Paladin |
| Feldgeschütze | VII Feldschlange | IX Bronzekanone |
| Artillerie | VIII Bombarde | X Artillerie, XIII Colossus |
| Panzerabwehr | X 57 mm | XII 120 mm, XIII Thor, XIV Hercules |

Für den AoC-Skorpion (#255) und Belagerungstürme in IV und VI (#256) ist noch offen, ob die Einträge im regulären Spiel verfügbar sind.
