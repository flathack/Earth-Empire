# Befestigungen in öffentlichen Angaben

Stand 30.12.2026 · Öffentliche Angaben und lokaler Tabellenabgleich. Die Laufzeitprüfung steht noch aus (#177).

## Mauern, Tore und Wachtürme

Die Community-Datenblätter von Empire Earth Heaven nennen für das Grundspiel getrennte Werte je Epoche:

| Bauwerk | Erste Epoche | Preis | Bauzeit | Grund-TP | Sicht | Sonstiges |
| --- | --- | --- | --- | ---: | ---: | --- |
| Mauerstück | III (Kupferzeit) | 10 Stein | 15 s | 7.000 | 1 | 1 × 1, wird an Stadtzentrum oder Hauptstadt modernisiert |
| Tor | III | kostenlose Umwandlung eines geraden Mauerzugs | ohne Bürger, sofort | 14.000 | 2 | 5 × 1, Umwandlung aus mindestens 5 aufeinanderfolgenden Mauerstücken |
| Wachturm | I (Vorzeit) | 175 Stein | 143 s | 1.000 | 4 | Angriff 50, Reichweite 4; Modernisierung an Stadtzentrum oder Hauptstadt |

Weitere öffentliche Angaben nennen im Turniermodus 210 Stein für Türme sowie reduzierte Trefferpunkte für Türme, Mauern und Tore. Die Angaben stammen aus [Wall](https://ee.heavengames.com/eeh/gameinfo/buildings/wall/), [Gate](https://ee.heavengames.com/eeh/gameinfo/buildings/gate/), [Tower](https://ee.heavengames.com/eeh/gameinfo/buildings/tower/) und [Buildings](https://ee.heavengames.com/eeh/gameinfo/buildings/).

## Umwandlung von Mauerstücken in Tore

Mauern werden als Linie zwischen zwei Punkten gebaut. Ein Tor kann laut den öffentlichen Angaben nur auf einem geraden Abschnitt aus mindestens fünf aufeinanderfolgenden Mauerstücken gesetzt werden. Ausgewählte Mauerstücke werden dabei ohne zusätzliche Kosten, ohne Bürger und unmittelbar in ein Tor umgewandelt. Das Tor lässt eigene und verbündete Einheiten passieren. Der [Leitfaden im Handbuch](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/254760/manuals/EE_Manual.pdf?t=1779813922#page=56) beschreibt den Grundablauf der Mauererrichtung; die genaue Umwandlungsregel ist hier nur über die öffentlichen Datenblätter belegt.

Seit Revision 3 unterstützt Flusswacht die [Umwandlung](../bauen.md#mauer-in-ein-tor-umwandeln) zusätzlich zum eigenständigen Torbau. Die Auswahl der Mitte, der Erhalt der vier Nachbarn und die proportionale Übernahme von Schäden sind Projektentscheidungen für freie Koordinaten.

## Modernisierung

Für Mauern, Tore und Türme nennt die öffentliche Verteidigungsforschung eine gemeinsame Reihe „Walls and Towers“ ab Epoche III mit weiteren Stufen in IV, VI, VIII, X und XIII; AoC ergänzt eine Stufe in XV. Die Stufen kosten 50, 100, 150, 200, 250, 300 und in AoC 100 Stein und dauern jeweils 45 Sekunden. Die angegebenen Zuwächse liegen bei Trefferpunkten, teils zusätzlich bei Turmreichweite. Quelle: [Technologies – Defense](https://ee.heavengames.com/eeh/gameinfo/technologies/defense/).

Der [Rust-Kern](../../crates/earth-sim/src/forts/modernization.rs) kennt die Reihenfolge der Modernisierungen. `npm run build:kernel` und anschließend `python3 tools/fort-audit.py` vergleichen die WASM-Werte mit den privaten Tabellen für Upgrades, Techniklinks, Typwechsel, Bauten und Kampf. Beide Editionen nennen Stadtzentrum und Hauptstadt als Forschungsort. Jede Stufe setzt die unmittelbar vorherige voraus.

| Epoche | Stein | Zeitrohwert | Projekttakte | Turmreichweite roh | Sicht roh |
|---|---:|---:|---:|---:|---:|
| III | 50 | 45.000 | 90 | 4 | 5 |
| IV | 100 | 45.000 | 90 | 5 | 6 |
| VI | 150 | 45.000 | 90 | 5 | 6 |
| VIII | 200 | 45.000 | 90 | 6 | 7 |
| X | 250 | 45.000 | 90 | 7 | 8 |
| XIII | 300 | 10.000 | 20 | 8 | 9 |
| XV (AoC) | 100 | 45.000 | 90 | 9 | 10 |

Die erste Stufe ersetzt nur den frühen Turm. Erst ab IV wechseln auch reguläre Mauern und Tore. In XIII und XV führen die lokalen Verknüpfungen zusätzlich Flugabwehrgebäude auf. Der Zeitrohwert in XIII weicht in beiden Editionen von der pauschalen öffentlichen Angabe ab. Die Projekttakte verwenden den Faktor 500 der Hospitalforschung. Die tatsächliche Laufzeit im Original ist noch ungemessen.

Ab [Revision 4](../bauen.md#befestigungen-modernisieren) nutzt die Partie diese Kette. Für die Spielbalance übernimmt der Rust-Kern die relativen Zuwächse je Bauwerk und rundet einmal pro Stufe vom ursprünglichen Projektwert auf. Die erste Turmstufe ergibt etwa 900 × 1.450 / 1.000 = 1.305 TP und aufgerundet 12 × 68 / 50 = 17 Schaden. Jede zusätzliche Einheit Rohreichweite erhöht Reichweite und Sicht um einen Weltmeter. Das sind Projektannahmen. Die tatsächliche Schadenswirkung, die Zeitskala und die Entfernung im Original sind noch zu messen. Flugabwehr und Sonderfamilien erhalten in dieser Reihe bisher keine Aufwertung.

## Trennung der Kennungen

Die drei Befestigungen verwenden in Flusswacht eigene Projektkennungen: Mauer 65537 (`0x10001`), Turm 65538 (`0x10002`) und Tor 65539 (`0x10003`), jeweils mit Projektfamilie 3. Sie stehen in [forts.rs](../../crates/earth-sim/src/forts.rs) und werden vom [Katalogprüfer](../../tools/rules/src/lib.rs) sowie im Schadensmodell zentral verwendet. Der Abgleich mit den lokalen Gold-Objektfamilien lässt diese Kennungen bewusst aus, damit sie nicht mit 16-Bit-Editionsobjekten verwechselt werden.

## Lokaler Tabellenabgleich

`python3 tools/fort-audit.py` liest die privaten Bauauswertungen aus `local/recherche/`. Alle sechs Tore des Grundspiels und alle neun der Erweiterung verweisen auf eine passende Mauer und haben keine Rohstoffkosten. Der Zeitwert 10.000 belegt für sich keine wirksame Wartezeit. Die Zuordnung läuft über das Objekt der Mauer, da die Anzeigenamen in der digitalen Epoche abweichen.

Die 19 regulären Bauvarianten von EE stimmen bei Grund-TP und rohem Angriff mit ihren Gegenstücken in AoC überein. AoC ergänzt drei reguläre Varianten in XV. Palisaden und Bambus sind gesonderte Familien. In III stehen für die reguläre Mauer 10 Stein und 7.000 TP, für das Tor 14.000 TP und für den Turm 175 Stein, 1.450 TP und 68 roher Angriff. Diese Werte wurden nicht als tatsächliche Schadens- oder Bauzeitmessungen übernommen.

Offen bleiben kontrollierte Partien zu Bauzeit, Torbreite, Schaden, Modernisierung, Sicht, Turniermodus und Sonderfamilien sowie der Abgleich der Kampftabellen je Epoche.
