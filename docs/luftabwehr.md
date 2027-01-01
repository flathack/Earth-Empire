# Luftabwehr und strategische Angriffe in `earth-sim`

Das deterministische Rust-Modell [strategic.rs](../crates/earth-sim/src/strategic.rs) (`strategic_version() == 1`, Teil von #75) kapselt Flugabwehr, strategische Bomber, ballistische Raketen, Raketenabwehr sowie konzentrische Explosionsradien mit kontinuierlichen Weltkoordinaten ohne Bauraster. Es bleibt vom laufenden WebSocket-Freispiel getrennt, bis 3D-Modelle, Freispiel-Befehle und Laufzeitmessungen aus beiden Gold-Editionen vorliegen.

## Stinger im Freispiel

Ab Epoche XII verteidigen stehende Stinger-Schützen in neuen freien Partien den Luftraum automatisch. Der nächste sichtbare feindliche Jäger innerhalb der eigenen Reichweite ist das Ziel. Marschierende Schützen und Späher setzen aus. Verbündete und Maschinen im Hangar sind sicher.

Alle Schützen wählen vor der Flugbewegung aus demselben Bestand. Mehrere Treffer auf ein Ziel werden gemeinsam abgerechnet. Der Server sendet die Flugspur nur bei Sicht auf beide Endpunkte und ohne Zielkennung. Der eigene Schütze zeigt die Fähigkeit im Auswahlfenster.

Das Freispiel verwendet Objekt 19 mit Angriffsklasse 7 und den regulären Verbesserungen. Ohne Boni beträgt die Reichweite 6 m und jeder Treffer gegen einen Jäger verursacht 55 Schaden. Das Katalogintervall 4 entspricht acht Simulationstakten. Die Klasse 40 des isolierten Szenarios unten gilt hier nicht. Zielpriorität und Taktung sind noch gegen das Original zu messen.

Neue freie Partien mit Endepoche ab XII nutzen `volley=2`. Ältere Spielstände und Wiederholungen behalten ihre bisherige Regel. Die Tests in `tests/flights.test.js` und `tests/visibility.test.js` prüfen unter anderem die Reichweitengrenze, gemeinsame Salven und den Kriegsnebel. Gegen einen laufenden Server mit gesetzter Variable `EARTH_URL` startet `STINGER=1 PROFILE=EE node tests/fighters-live.mjs` den Test mit zwei Browserprofilen. Für die Erweiterung `PROFILE=AoC` verwenden.

## Quellen und vorläufige Werte

- **Epochengrenzen** folgen [epochen.csv](recherche/epochen.csv) und [einheiten.md](recherche/einheiten.md): Flugplatz, Jäger, konventionelle Bomber und Flak ab Epoche X, Nuklearbomber ab Epoche XI, tragbare Flugabwehr (Stinger), SAM-Batterien, Raketensilos und Raketenabwehr ab Epoche XII.
- **Stinger-Schütze** übernimmt die Live-Katalogwerte aus [infantry.js](../web/infantry.js) (Objekt 19, Epoche XII, 265 TP, Angriff 55, Reichweite 6 m, Intervall 4 Takte).
- **Schadensfaktoren** nutzt der Kern direkt aus [damage.rs](../crates/earth-sim/src/damage.rs): Flugabwehrklasse 40 erzielt 125 % gegen Jäger (Familie 5) und 100 % gegen Bomber (Familien 20 und 42); Jäger (Klasse 12) erzielen 140 % gegen Bomber mit Rundung zur geraden Zahl.
- **Vorläufige Szenariowerte** (noch gegen die Originalspiele zu vermessen):

| Einheit / Waffe | Ab Epoche | Reichweite | Eigene Sicht | Trefferpunkte | Schaden / Wirkung |
| --- | ---: | ---: | ---: | ---: | --- |
| Flak (`Flak`) | X | 10,0 m | 11,0 m | 750 | 28 (Klasse 40, alle 4 Takte) |
| Stinger (`Stinger`) | XII | 6,0 m | 8,0 m | 265 | 55 (Klasse 40, alle 4 Takte) |
| SAM-Batterie (`Sam`) | XII | 14,0 m | 10,0 m | 1.100 | 75 (Klasse 40, alle 6 Takte) |
| Raketenabwehr (`AntiMissile`) | XII | 16,0 m | 12,0 m | 900 | Fängt ballistische Raketen ab (20 Takte Erholung) |
| Strategischer Bomber | X | – | – | 650 | Rüstung 2, 0,9 m/Takt, Kern 2,0 m (180) / Außen 4,5 m (90) |
| Atombomber | XI | – | – | 850 | Rüstung 4, 0,8 m/Takt, Kern 5,0 m (1.200) / Außen 10,0 m (450) |

## Sicht-, Reichweiten- und Flächenregeln

- **Sichtbindung:** Parkende Flugzeuge im Hangar sind für den Gegner unsichtbar und werden nicht beschossen. Luftabwehr und Raketenabwehr greifen nur fliegende feindliche Ziele an, die innerhalb der Waffenreichweite liegen **und** durch eine lebende eigene Einheit oder Radaranlage aufgeklärt werden. SAM (14 m Reichweite bei 10 m Eigensicht) und Raketenabwehr (16 m bei 12 m Eigensicht) nutzen ohne vorgeschobenen Aufklärer nur ihre Eigensicht.
- **Priorität und Abbruch vor Abwurf:** Gleichzeitig bereite Abwehrstellungen priorisieren Atombomber vor konventionellen Bombern und Jägern (bei Gleichstand kürzeste Distanz, dann niedrigste ID). Alle Flugabwehrtreffer eines Takts wirken vor dem Bombenabwurf: Ein abgeschossener Bomber löst keine Explosion aus.
- **Flächenwirkung und Eigenbeschuss:** Konventionelle und atomare Explosionen wirken gleichzeitig auf alle lebenden Landeinheiten, Gebäude, Abwehrstellungen und Überwasserschiffe innerhalb des geschlossenen Kreises — einschließlich eigener Objekte (Kollateralschaden). Getauchte U-Boote bleiben von Luftexplosionen verschont. Zerstörte Flugplätze vernichten geparkte Maschinen; fliegende Bomber weichen beim Rückflug auf den nächsten intakten eigenen Flugplatz aus.

## Reproduzierbare Prüfung

```sh
cargo test --locked -p earth-sim --test strategic
cargo run --locked --release -p earth-sim --example strategic
npm run build:kernel
node --test tests/strategic.test.js
node tools/check-strategic.mjs
```

`tools/check-strategic.mjs` vergleicht alle 121 Schritte beider Szenarien (EE Epoche XII Flugabwehr + Ausweichlandung sowie AoC Epoche XV Raketenabwehr + Atomschlag mit Kollateralschaden und getauchtem U-Boot) zwischen nativem Rust und WebAssembly in Chromium sowie alle exportierten Kernel-Funktionen.

## Offene Punkte

- Laufzeitmessungen in EE Gold und AoC Gold für Flak-, SAM-, Stinger-, Bomber-, Atom- und Raketenabwehrwerte (Reichweiten, Nachladezeiten, Explosionsabfall, Gebäudeschaden, Treibstoff und Höhenregeln).
- Freispiel-Integration mit Bauaufträgen, 3D-Modellen (#366), Server-Sichtfilterung, Spielständen, Replays und Browser-Steuerung.

### Browserprüfung

Zwei parallele Docker-Testpartien mit je zwei Chromium-Clients liefen bei 1920 × 1080 auf einer RTX 5070 Ti (ANGLE/Vulkan). Im Vordergrund wurden ab dem ersten Schuss über jeweils eine Sekunde rund 60 Bildintervalle pro Sekunde gemessen. In beiden Profilen sank die Stärke des Jägers nach zwei Treffern von 425 auf 315. Nach dem Wiederbeitritt ging der feindliche Jäger verloren und der eigene blieb im Hangar. Die kurze Messung gilt nur für diese kleine Szene.
