# Earth Empire · 2027 Edition

Ein historisches 3D-Echtzeitstrategiespiel für den Browser. Das Ziel sind 15 Epochen, große Schlachten und eine möglichst fotorealistische Welt mit eigenen Modellen, Texturen und Kampagnen.

**Stand** · Die spielbare Flusssiedlung und die Ebene laufen mit Node.js und Three.js. Die Migration auf Rust ist geplant. Der Prototyp bleibt währenddessen als spielbare Vergleichsversion erhalten.

## Lokal spielen

Mit Docker Compose im Projektordner starten.

```sh
docker compose up -d --build --wait
```

[Spiel öffnen](http://127.0.0.1:8080/) · [Ebene mit Startwert 42](http://127.0.0.1:8080/?room=Ebene42&mapType=plains&seed=42) · [Steuerung und Mehrspieler](docs/prototyp.md)

Für eine gemeinsame Partie denselben Raum in zwei Browserprofilen öffnen. Zum Beenden `docker compose down` ausführen. Spielstände bleiben im Volume erhalten.

Für die Rust-Migration gibt es einen [separaten Compose-Start mit WASM-Versionsprüfung, lokalem TLS und Anleitung zur Rückkehr](deploy/README.md).

## Entwicklung

[Rust-Plan](ROADMAP.md) · [Roadmap #55](https://github.com/flathack/Earth-Empire/issues/55) · [Mitarbeiten](AGENTS.md) · [Recherche](docs/recherche/README.md)

Zuerst wandern Kartengenerator und Simulation nach Rust. Danach folgen der autoritative Server und der Browser-Client mit WebAssembly. Jeder Schritt muss gespeicherte Vergleichspartien und echte Browserläufe bestehen.
