# Zwei Browser bis zur Eroberung

Am 29.12.2026 spielten zwei isolierte Chromium-Profile über den Rust-Endpunkt auf der Flusskarte. Beide Testspieler erhielten ausschließlich ihre eigenen gefilterten Ansichten. Der zweite Browser lud die Seite im laufenden Spiel neu. Die Spieler sammelten Rohstoffe, bildeten Truppen aus, errichteten Gebäude, forschten und wechselten in die Bronzezeit. Das Skript verlangt Angriffsbefehle beider Seiten und lehnt Partien mit Aufgabe ab.

## Vergleich der Serverprotokolle

Im [Vergleichslauf](vergleich.json) auf ae78854 und in der [Partie auf einem frischen Compose-Stack](partie.json) auf 12e40bd gewann Spieler 1 durch Eroberung. Beide Protokolle enthalten 170 Befehle und 22 Prüfpunkte. Beide Wiederholungen erreichten jeweils die eigene gespeicherte Endprüfsumme. Die ersten Befehle erfolgten um einen Simulationsschritt versetzt.

| Ereignis | Vergleich | Frischer Stack |
| --- | ---: | ---: |
| Erste Ladung beider Seiten | 31 | 32 |
| Erste Ablieferung | 57 | 58 |
| Erste ausgebildete Einheit | 77 | 78 |
| Erste Forschung abgeschlossen | 93 | 94 |
| Erstes Gebäude fertig | 110 | 111 |
| Bronzezeit | 383 | 384 |
| Spieler 2 lädt neu und tritt wieder bei | 403 | 404 |
| Erste Angriffsbefehle beider Seiten | 623 | 624 |
| Sieg | 2109 | 2110 |

## Drei Ansichten derselben Partie

Die [Bildzeiten](bildzeiten.json) gehören zur zweiten Partie. In der mittleren Entfernung dauerte das längste Intervall etwa zwei Bildwechsel eines 60-Hz-Monitors.

| Abstand | Mittel in ms | 95. Perzentil in ms | Maximum in ms |
| --- | ---: | ---: | ---: |
| [68, Übersicht](camera-68.png) | 16,67 | 16,7 | 16,8 |
| [32, Siedlung](camera-32.png) | 17,08 | 16,8 | 33,3 |
| [12, Nahansicht](camera-12.png) | 16,67 | 16,7 | 16,8 |

![Siedlung und Brücke im pausierten Gefecht bei Schritt 650](camera-32.png)

## Reproduktion unter Linux

Docker mit Compose, die [Rust-Entwicklungsumgebung](../../rust.md), Node.js und Chromium mit Vulkan werden benötigt. Einen eigenen Compose-Projektnamen und einen freien lokalen Port verwenden.

```sh
npm ci
npm run build:kernel
npx playwright install chromium
export COMPOSE_PROJECT_NAME=earth-check87-$(date +%s)
export EARTH_PORT=18187 EARTH_URL=http://127.0.0.1:18187
docker compose up -d --build --wait
node tests/duel.mjs
node tests/duel-review.mjs
docker compose down
```

[Das Duell](../../../tests/duel.mjs) zeichnet Befehlsarten, Sieger und Zeitpunkt des Neuladens unter `build/duel/match.json` auf. [Die Prüfung](../../../tests/duel-review.mjs) liest den zugehörigen Spielstand aus demselben Compose-Projekt und vergleicht den rekonstruierten Endzustand mit der Prüfsumme. Nur eine temporäre Kopie mit freien Testplätzen gelangt in den zweiten Container. Die Originaldatei bleibt unverändert. Die Zeitpunkte von Lieferung, Fertigstellung und Forschung stammen aus dem nachgespielten Zustand. Angriffsbefehle stammen aus dem Serverprotokoll. Ein Wiederbeitritt ist ein Browserereignis.

## Messbedingungen und Grenzen

Ryzen 7 7800X3D, RTX 5070 Ti, Chromium 151.0.7922.34 mit ANGLE und Vulkan. Die Testspieler verwendeten die reduzierte Grafik bei 1100 × 700. Die drei Bilder stammen aus der pausierten Wiederholung in voller Qualität bei 1280 × 800. Beide Browser konnten unabhängig vor- und zurückspringen. Browser 1 stand bei Schritt 650, Browser 2 bei Schritt 0. Nach zehn Aufwärmintervallen wurden jeweils 120 Abstände zwischen `requestAnimationFrame`-Aufrufen ausgewertet. Das misst die Bildfolge im Browser. GPU-Zeiten und die Leistung bei laufenden Großschlachten bleiben offen.

- Der Vergleich verwendet zwei Läufe von Dawn to Orbit. Eine mit denselben Eingaben vermessene Partie der Gold Edition fehlt. Netzwerkzeiten können die Zeitpunkte der Befehle zwischen den Läufen verschieben.
- Freie Baupositionen ohne Raster sind eine beabsichtigte Abweichung. Für Bewegungen, Kampf und Sicht sind die absoluten Zeiten und Entfernungen noch nicht vollständig kalibriert.
- Das Spiel rendert die vollständige Karte weiterhin mit Three.js und WebGL 2. Die Modelle, Materialien und Vegetation erfüllen das fotorealistische Ziel noch nicht.
- Axum bedient die Browser. Der Spielprozess verwendet Rust über WASM und JavaScript. Der vollständige native Betrieb bleibt in [#141](https://github.com/flathack/Dawn-to-Orbit/issues/141) offen.
