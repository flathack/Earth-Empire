# Belagerungswerkstatt und Rammböcke

In einer neuen freien Partie in Epoche IV, V oder VI Bürger auswählen und die **Belagerungswerkstatt** für 275 Holz auf freiem Land platzieren. Die Vorschau und der Server verwenden die Weltkoordinaten ohne Raster. Die Werkstatt hat 1.250 Grund-LP und benötigt 110 Arbeitstakte. Mehrere Bürger können gleichzeitig bauen.

In der fertigen Werkstatt einen Rammbock ausbilden, anschließend das Gerät auswählen und ein gegnerisches Gebäude rechts anklicken. Einheiten und andere Rammböcke sind keine gültigen Ziele. Beim Angriff misst die Simulation die Entfernung bis zum Rand des Ziels. Der Balken trifft direkt. Pfeile der einfachen Bogenschützen wirken gegen die Zielfamilie 30 mit zehn Prozent des Grundschadens. Die Waffengattung, Rüstung und Moral fließen zusätzlich in die Berechnung ein.

| Gerät | Ab Epoche | Holz | Gold | Ausbildung | LP | Angriff | Reichweite |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Rammbock](bilder/belagerung/EE-close.jpg) | IV | 80 | 80 | 8 s | 275 | 125 | 0,7 m |
| [Schwerer Rammbock](bilder/belagerung/AoC-close.jpg) | VI | 80 | 80 | 8 s | 325 | 200 | 1,1 m |

Wer vor VI startet, bezahlt in VI einmalig 50 Holz und 50 Gold für den Wechsel. Nach 120 Takten wechseln vorhandene Geräte, Passagiere und ausstehende Bestellungen zur schweren Variante. Der relative Gesundheitszustand und [gekaufte Ränge](attribute.md#berittene-bogenschützen-und-rammböcke) bleiben erhalten. Bei einem Start in VI ist die schwere Variante bereits verfügbar. Jedes Gerät belegt einen Bevölkerungs- und einen Transportplatz.

## Abgleich und Grenzen

Die lokale Gold Edition liefert in beiden Profilen die Werkstatt 63, Geräte 102 und 287, die Aufwertung 737, Angriffsklasse 19 und Verbesserungsprofil 12. Der [Rust-Kern](../crates/earth-sim/src/siege.rs) verwendet den beschleunigten Spieltakt. Auf eine Mauer mit 450 LP entfallen ohne Reparatur vier beziehungsweise drei Treffer im Abstand von acht Takten. Die Zeitwerte, 0,25 m Fahrt je Takt und die Sicht gemäß Flussregeln sind noch im laufenden Original abzugleichen.

Die Komponente `siege` in Version 1 gilt für neue freie Partien. Ältere Spielstände und Kapitel bleiben unverändert. Ab VII endet die Ausbildung von Rammböcken. Die Werkstatt ist dort vorläufig nicht neu baubar, weil Katapulte und spätere Geschützlinien noch fehlen (#253). Vorhandene Geräte bleiben steuerbar. Bedienmannschaften und eigene Zerstörungseffekte sind offen (#254).

## Reproduzieren

Nach `npm run build:kernel` prüfen `node --test tests/ram.test.js tests/ram-model.test.js tests/siege-workshop.test.js` beide Profile. Die Versuche umfassen Mauern, Tore, Türme, Aufwertungen, Erstattungen und Spielstände. Der lokale Abgleich mit `node tools/check-damage.mjs` vergleicht 2.520 beziehungsweise 2.622 Angriffs- und Zielpaare mit den privaten Tabellen. Der [Katalogtest](regelkatalog.md) prüft zusätzlich die Typwechsel.

`node tests/ram-live.mjs` startet gegen Docker zwei Chromium-Clients je Partie. Die erste Seite lädt während der Ausbildung neu. Die zweite Seite baut eine Mauer. Nach deren Zerstörung zoomt die erste Seite auf die Werkstatt und zählt drei Sekunden lang die Renderaufrufe. Unter Linux mit Chromium 151, Vulkan, RTX 5070 Ti und Ryzen 7 7800X3D bei 1920 × 1080 ergaben sich 58,7 Aufrufe/s in [EE](bilder/belagerung/EE-strike.jpg) und 60,0 in [AoC](bilder/belagerung/AoC-strike.jpg). Die beiden kleinen Szenen geben keine Auskunft über große Schlachten. Die Spielstände bei Takt 262 und 250 stimmten mit den jeweiligen Replays überein.
