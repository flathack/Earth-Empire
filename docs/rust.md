# Rust entwickeln

Für das Spiel genügt `docker compose up -d --build --wait`. Das Build-Image kompiliert den Kern. Im laufenden Container werden weder Cargo noch ein Editor benötigt.

Für die Entwicklung außerhalb von Docker werden Rustup, Node.js 24 und npm benötigt. [rust-toolchain.toml](../rust-toolchain.toml) legt Rust 1.100.1, rustfmt, Clippy und das WASM-Ziel fest. Im Projektordner ausführen.

```sh
rustup show active-toolchain
cargo fmt --all --check
cargo clippy --locked --workspace --all-targets -- -D warnings
cargo test --locked --workspace
npm ci
npm test
npx playwright install chromium
docker compose up -d --build --wait
node tests/kernel.mjs
```

`npm test` und `npm start` bauen das Modul vor dem Start. Wer einzelne Node-Tests oder Messwerkzeuge direkt aufruft, muss nach dem Checkout und nach Rust-Änderungen zuerst `npm run build:kernel` ausführen. Die Datei `web/earth_sim.wasm` ist ein lokales Build-Artefakt. Für `tests/plains.mjs` wird ein Vulkan-fähiger Chromium benötigt.

## Schnittstellen

- [earth-protocol](../crates/earth-protocol/src/lib.rs) prüft Platzanzahl und Startwert. Die binäre Kartenanfrage ist separat versioniert. Das Netzwerkprotokoll des bisherigen Servers bleibt JSON.
- [earth-sim](../crates/earth-sim/src/lib.rs) erzeugt die Kartenobjekte beider Startaufstellungen in fester Reihenfolge. Die [Node-Anbindung](../src/plains.js) liest die Daten vor dem nächsten Aufruf aus dem WASM-Speicher. Eigentümer, Profilwerte und Ausrüstung weist derzeit die JavaScript-Simulation zu.
- [Vergleichsdaten](../tests/map-compat.test.js) aus a41feea sichern 112 Startzustände und 4096 Ebenenlayouts. Prüfsummen nur bei beabsichtigten, versionierten Änderungen ersetzen. [Browservergleich](../tests/kernel.mjs) prüft den ersten Zustand bei Tick 0 nativ, im ausgelieferten WASM und in beiden Serverprofilen. Spätere Schritte sind noch kein nativer Rust-Lauf.
