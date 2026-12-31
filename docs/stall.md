# Stall und Reiterei

In einer neuen freien Partie der Epochen III bis IX Bürger auswählen, **Stall** anklicken und auf trockenem, freiem Boden platzieren. Die Weltkoordinaten bleiben auch beim Laden unverändert. Der Bau kostet ohne Boni 225 Holz und benötigt 90 Arbeitsschritte. Die Grundhaltbarkeit beträgt 1.250 LP.

Der Querbalken liegt in beiden Boxen bei 2,91 m über dem Baugrund. Zwischen der höchsten Stelle der Pferde und dem Balken bleiben rund 60 cm. Die Boxentüren sind halbhoch. Die Pferde behalten ihre Modellgröße. Der [Test](../tests/stable-model.test.js) prüft in allen vier Baustilen beide Detailstufen.

[Vorher](bilder/werkstatt/vergleich-alt.jpg) und [nachher](bilder/werkstatt/vergleich-neu.jpg) zeigen den Stall neben der [Werkstatt](belagerung.md#werkstattmodelle) mit vier Bürgern. Zum Wiederholen nach dem Docker-Start `SCALE_YARD=4 EARTH_URL=http://127.0.0.1:8081 node tests/settlement-scale.mjs` ausführen. Die nähere Ansicht erreichte bei 1920 × 1080 auf der RTX 5070 Ti mit Chromium 151 und Vulkan jeweils rund 60 FPS. Über alle sechs Werkstattvarianten lagen die Stichproben bei parallelen Tests zwischen 42 und 61 FPS.

![Ausbildung in der Bronzezeit](bilder/stall/auswahl.jpg)

Jeder Reiter belegt zwei Bevölkerungsplätze und zwei Plätze im Transportboot. Die Ausbildung reserviert die Bevölkerung sofort. Kosten in der Tabelle sind Nahrung und Gold vor Boni.

| Einheit | Epochen | Kosten | Schritte | LP | Angriff | Aufwertung vom Vorgänger |
|---|---|---|---:|---:|---:|---|
| Reiter | III–IX | 60 + 60 | 86 | 240 | 17 | – |
| Speerreiter | IV–VI | 60 + 60 | 86 | 290 | 23 | – |
| Kriegselefant | IV | 120 + 80 | 96 | 600 | 23 | – |
| Kataphrakt | V–IX | 60 + 60 | 86 | 440 | 24 | Reiter für 65 + 65 |
| Ritter | VI | 60 + 60 | 86 | 400 | 38 | Speerreiter für 80 + 80 |
| Königlicher Kürassier | VII–IX | 60 + 60 | 86 | 605 | 40 | Kataphrakt für 95 + 95 |
| Kaiserlicher Kürassier | IX | 60 + 60 | 86 | 655 | 60 | Königlicher Kürassier für 120 + 120 |
| Persische Kavallerie | V | 55 + 55 | 80 | 225 | 18 | – |
| Karabinier | VII–IX | 70 + 65 | 86 | 425 | 55 | – |
| Dragoner | IX | 70 + 65 | 86 | 480 | 65 | Karabinier für 120 + 120 |

Die Dragoner-Aufwertung dauert 120 Schritte, alle übrigen 100. Eine Aufwertung ersetzt den Vorgänger auch in laufenden Aufträgen und an Bord. Bei einem späten Spielstart gelten die bis zur Startepoche verfügbaren Aufwertungen als freigeschaltet. Neue freie Partien nutzen `stable: 3`. Version 2 behält den Einzelangriff des Kriegselefanten. Version 1 bleibt bei sieben Nahkämpfern. Partien ohne Stallkomponente behalten ihr früheres Angebot.

![Eigene Modelle der sieben Nahkämpfer](bilder/stall/reiter.jpg)

## Trampelschaden

Der Kriegselefant trifft bei jedem Schlag zusätzlich Ziele im Umkreis von 1,1 m um sich selbst. Der Schaden nimmt innerhalb des Kreises nicht ab. Der Schutz jedes Ziels zählt separat. Eigene Truppen und Gebäude sind sicher. **Auch Verbündete können Schaden nehmen.** Sie greifen den Elefanten deshalb nicht an.

[Messung und Grenzfälle](recherche/laufzeit.md#trampelschaden-des-kriegselefanten) · [Spielstand und Replay](../tests/trample.test.js)

Mit `TRAMPLE=1 GALLERY=1 GPU=1 node tests/stable.mjs` Ausbildung, Sammelpunkt, Laden und Auswahl in beiden Profilen testen. [Full-HD-Aufnahme mit ausgewähltem Kriegselefanten](bilder/stall/kriegselefant.jpg).

## Berittene Fernkämpfer

Die [persische Kavallerie](bilder/stall/persisch.jpg) wirft bis zu fünf Meter weit. Ihr Speer kann das Ziel verfehlen. Der [Karabinier](bilder/stall/karabinier.jpg) schießt vier Meter weit und lädt zehn Takte lang nach. Der [Dragoner](bilder/stall/dragoner.jpg) erreicht fünf Meter und lädt in sechs Takten nach. Alle drei nutzen die [Zivilisationsboni der berittenen Fernkämpfer](zivilisationen.md#berittene-fernkämpfer).

Die KI bildet beim ersten geeigneten Auftrag bevorzugt einen verfügbaren berittenen Fernkämpfer aus. Hat sie diesen Typ bereits im Feld, wählt sie eine Eskorte. Das ist eine eigene taktische Entscheidung. Der Test `tests/stable-civ.test.js` lässt einen rabattierten Karabinier an Bord gehen, steigt in Epoche IX auf und prüft beim Wechsel zum Dragoner auch die Rückerstattung eines abgebrochenen Auftrags.

![Wurf und Schusshaltung im Modelltest](bilder/stall/fernkampf.jpg)

## Nachweise und Grenzen

Die Rust-Regeln stehen in [stable.rs](../crates/earth-sim/src/stable.rs). Nach dem WASM-Build vergleicht `node tools/check-stable.mjs` die privaten Tabellen Bauten, Objekte, Kampf, Upgrades und Typwechsel für EE und AoC. Maßgeblich für die Kürassier-Aufwertung sind Auslöser und Zielobjekt. Der Ereignisname nennt fälschlich Dragoner. Für die Schwertlinie und den Stall gilt laut gedrucktem Technologiebaum einschließlich IX bei Endwert 8. Die Umrechnung der Zeitwerte durch 500 folgt dem Bogenschießplatz. Eine Messung der Laufzeiten in Vergleichspartien steht aus.

Sondereinheiten wie die Gefährtenreiterei und maurische Reiter fehlen bewusst im regulären Angebot. Gruppe 35 enthält Speerreiter und Ritter sowie Sonderfälle, Gruppe 36 die Familien 15 und 48 einschließlich Kriegselefant (#299).

`node --test tests/stable.test.js` prüft unter anderem die KI, manipulierte Zahlungen und Replay-Prüfsummen. `node tests/stable.mjs` prüft am laufenden Docker-Server Bau, Ausbildung und Neuladen in Deutsch und Englisch. Die [Nahansicht nach dem Laden](bilder/stall/stall.jpg) zeigt den aktuellen Grafikstand.

Mit `GALLERY=1 GPU=1 node tests/stable.mjs` zum Sammelpunkt reiten, neu laden und die drei Fernkämpfer bei 1920 × 1080 aufnehmen. Auf dem Ryzen 7 7800X3D mit RTX 5070 Ti, Chromium 151 und Vulkan ergaben sich in dieser Reihenfolge 60, 60 und 55 Browser-Bildcallbacks pro Sekunde über jeweils drei Sekunden. Bei 1280 × 800 fiel der Karabinier-Durchlauf während paralleler Tests auf 19 und erreichte bei isolierter Wiederholung 60. Diese kurzen Messungen belegen keine dauerhafte Bildrate. Anatomie, Materialien und die historische Ladesequenz bleiben in #228 offen.
