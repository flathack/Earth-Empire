# Handelsmarkt · Nah- und Fernmodell für #366

[Entwurf im Katalog](../../../docs/modelle/bedarf.md) · [Größenvergleich](https://github.com/flathack/Earth-Empire/issues/366#issuecomment-8227219464) · [Browserprüfung](https://github.com/flathack/Earth-Empire/issues/366#issuecomment-8227271493)

Beide GLBs zeigen dasselbe Gebäude mit einem offenen Hof. Beim Vergleich in Flusswacht die Modelle einzeln am selben Ursprung einsetzen. Eine Einheit entspricht einem Meter, Y zeigt nach oben. Der Ursprung liegt mittig auf Geländehöhe. Die Breite beträgt etwa 9 m, die Tiefe 9,2 m. Das Spiel lädt diese Dateien nicht automatisch.

| Datei | Dreiecke | GLB in Bytes | Puffer und Karten in Bytes | Unterkante |
|---|---:|---:|---:|---:|
| [Nahansicht](near.glb) | 14.799 | 1.271.404 | 2.112.716 | −0,065 m |
| [Fernansicht](far.glb) | 3.600 | 647.156 | 1.365.584 | −0,161 m |

Beide Dateien bestehen die [Rust/WASM-Importprüfung](../../../docs/asset-import.md). Die Unterkante der Fernversion liegt nach der Vereinfachung knapp zehn Zentimeter tiefer. Vor dem Spieleinsatz müssen der Übergang zwischen den Stufen, die verzerrten Texturen an der Rückseite, der Detailverlust am Dach sowie Bau- und Schadensphasen geprüft und bearbeitet werden.

## Herkunft und Nutzung

Geometrie und Texturen wurden am 30.12.2026 mit Tripo Studio v2.5 im kostenlosen Tarif aus einer Textbeschreibung erzeugt. Die Bearbeitung in Blender 5.3.1 umfasste Skalierung, Sockelschnitt, Netzvereinfachung und eingebettete PNGs für Basisfarbe, Normalen und ORM in 256 × 256 Pixeln.

Die Weitergabe dieser bearbeiteten Modelle stützt sich auf [Tripo, Abschnitt 5.2.1 der Bedingungen vom 13.11.2026](https://www.tripo3d.ai/terms). Die [Tarifhilfe](https://www.tripo3d.ai/help/billing/free-plan-features-and-trial-information) macht zur kommerziellen Nutzung abweichende Angaben. Ein späteres Abo ändert gemäß Abschnitt 5.2.2 die Einstufung bestehender Ausgaben nicht automatisch. Vor einer kommerziellen Veröffentlichung mit Tripo klären. Rechte Dritter bleiben unberührt.
