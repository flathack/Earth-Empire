// Production proposals beyond the playable catalogue. Epoch is the intended
// visual starting point, never a rule about availability or upgrade costs.
// Basis: docs/recherche/{einheiten.md,epochen.csv}, docs/weltraum.md,
// docs/infanterie.md, docs/belagerung.md and the project's own web/stories.js.
// The last field, when present, tunes the stand-alone studio study only.
export const needs=[]
function series(group,shape,rows,source){
  for(const [id,de,epoch,brief,design] of rows){
    needs.push({id,de,group,epoch,brief,shape,...(design?{design}:{}),...(source?{source}:{})})
  }
}

series('Landtruppen','dog',[
  ['scout-hound','Spürhund','I','Schlanker, wolfsähnlicher Hund mit Stehohren, dichtem Nackenfell und Lederhalsband.'],
])
series('Landtruppen','person',[
  ['healer-imperial','Feldscher','VIII','Wollrock, zweireihige Knöpfe, braune Arzttasche und Stoffbinden.'],
  ['healer-trench','Sanitäter im Stellungskrieg','X','Grauer Mantel, breiter Stahlhelm, Gamaschen und Verbandtasche.'],
  ['healer-field','Feldsanitäter','XI','Olivfarbene Uniform mit Koppel, Helm, Feldflasche und Sanitätsrucksack.'],
  ['healer-digital','Mobiler Rettungsdienst','XIII','Schutzweste mit türkisfarbenen Einsätzen, Diagnosegerät und kleinem Einsatzkoffer.'],
  ['air-drop','Fallschirmjäger','X','Sprungkombi, Brustreserve, Rucksack und separat montierte Schirmkappe mit Leinen.'],
  ['citizen-militia','Bürgermiliz','IX','Arbeitskleidung, Schulterriemen und Gewehr als austauschbare Ausrüstung.'],
  ['stealth-agent','Cyberinfiltrator','XIII','Dunkler segmentierter Schutzanzug, schmaler Sichtschlitz und Rechner am Unterarm.'],
])
series('Fahrzeuge','tank',[
  ['box-armor','Kastenpanzer','X','Hohe genietete Stahlkabine über kurzen Ketten, breite Frontblende und Dachluke.'],
  ['lozenge-armor','Rautenpanzer','X','Hohe umlaufende Ketten flankieren niedrigen Rumpf mit seitlichen Erkern.'],
  ['track-flak','Flak auf Ketten','X','Offene Plattform und hoher Richtstand mit nach oben geschwenktem Rohr.'],
  ['medium-armor','Mittlerer Kampfpanzer','XI','Kantiger Turm, geschraubte Seitenplatten, schmales Fahrwerk.'],
  ['cast-armor','Gusspanzer','XI','Runder Gussturm, geneigte Front und hohe Wanne, außen verstaute Ausrüstung.'],
  ['flame-armor','Flammpanzer','XI','Kurze Frontdüse, außenliegende Leitungen und gepanzerte Heckbehälter.'],
  ['wedge-armor','Keilpanzer','XII','Flacher breiter Turm mit Keilfront und durchgehenden Kettenschürzen.'],
  ['composite-armor','Verbundpanzer','XII','Blockpanzerung, lange Turmrückseite und drehbare Optiken.'],
  ['network-armor','Digitaler Kampfpanzer','XIII','Flacher Fernbedienturm, verteilte Sensoren und mehrteilige Seitenpanzerung.'],
  ['sensor-flak','Mobile Flugabwehr','XIII','Ortungsschüssel und beidseitige schwenkbare Startbehälter auf Ketten.'],
  ['nano-armor','Nanopanzer','XIV','Geteiltes Fahrwerk, kompakte Geschützeinheit und helle Keramikplatten.'],
  ['hover-armor','Schwebepanzer','XIV','Freiliegende Schubgondeln anstelle von Ketten, flacher Rumpf und Steuerlamellen.'],
])
series('Fahrzeuge','truck',[
  ['haul-truck','Nachschubwagen','X','Lastwagen mit schmaler Haube, offener Pritsche, Spriegeln und Ersatzrad.'],
  ['mobile-interceptor','Mobile Raketenabwehr','XIII','Vierachsiger Lastwagen mit neigbarem Röhrenpaket und ausfahrbaren Stützen.'],
  ['ore-rover','Erzsammler','XV','Geländegängiger Rover mit kleinem Sammelbehälter und Greifarm.'],
  ['ore-hauler','Schwerer Erztransporter','XV','Großräder, erhöhte Fahrerkabine und breite Kippmulde.'],
  ['dune-rover','Dünenpatrouille','XV','Kurzer Geländewagen mit Ballonreifen, geschlossener Kabine und Sensormast.'],
])
series('Robotik','mech',[
  ['breacher','Durchbruchroboter','XIII','Massiger Brustpanzer und zwei tief geführte Stoßarme.'],
  ['beam-walker','Strahlenläufer','XIII','Schmaler hochbeiniger Träger mit rechteckigen Projektoren an den Armen.'],
  ['optic-walker','Zielroboter','XIII','Zentrale große Optik im Rumpf und kurze Gelenkarme.'],
  ['assault-walker','Angriffsläufer','XIII','Niedrige Schulterpartie mit zwei Mehrfachwerfern, breite Standflächen.'],
  ['breacher-ii','Durchbruchroboter II','XIV','Verstärkte Unterarme, schwere Schulterbügel und Beinschilde.'],
  ['beam-walker-ii','Strahlenläufer II','XIV','Doppelte Projektoren, erhöhte Sensoren und schmale Kühlfinnen.'],
  ['optic-walker-ii','Zielroboter II','XIV','Mehrteilige Linsenfassung, Zusatzsensoren und geschlossener Hüftpanzer.'],
  ['assault-walker-ii','Angriffsläufer II','XIV','Abgesetzte Werfer an breiten Schulterträgern, gekapselte Beine.'],
  ['siege-mech','Schwerer Belagerungsläufer','XIV','Breite Rumpfwiege, überhöhte Rückenlafette und große Stützfüße.'],
  ['repair-mech','Reparaturroboter','XIII','Helle Verkleidung, Werkzeugarm, feine Greifer und Wartungspaneele.'],
  ['field-mech','Feldgenerator','XIII','Ringantenne über einem gedrungenen Träger, gerippte Kühler.'],
  ['drone-mech','Drohnenträger','XIII','Seitlich offene Buchten mit herausnehmbaren Kleindrohnen.'],
  ['disruptor-mech','Störroboter','XIV','Dunkle Panzersegmente und gestaffelte Sendeelemente am Rücken.'],
  ['relay-mech','Steuerroboter','XIV','Drei helle Antennen über einem gepanzerten Leitstand mit Sensorband.'],
])
series('Flugzeuge','balloon',[
  ['scout-balloon','Aufklärungsballon','IX','Segmentierte Stoffhülle mit Lastnetz und geflochtenem Korb.'],
  ['observation-balloon','Fesselballon','X','Längliche Hülle, Leitflächen am Heck und aufgehängte Beobachtungsgondel.'],
])
// Plane study: number of engines, wing sweep, wing count, special form.
series('Flugzeuge','plane',[
  ['patrol-boat-plane','Patrouillenflugboot','X','Hochdecker mit zwei Motorgondeln, Bootsrumpf und Stützschwimmern.',[2,.03,1,'float']],
  ['canvas-fighter','Doppeldecker','X','Kompakte verspannt gebaute Tragflächen und offenes Cockpit hinter dem Sternmotor.',[1,.02,2]],
  ['canvas-triplane','Dreidecker','X','Drei kurze Flächen, Streben und festes Fahrwerk mit großen Rädern.',[1,0,3]],
  ['canvas-bomber','Früher Bomber','X','Zwei Tragflächenebenen mit großer Spannweite, langer Rumpf und zwei Motoren.',[2,.05,2,'heavy']],
  ['prop-interceptor','Propellerabfangjäger','XI','Kurze elliptische Flächen, enger Motorvorbau, flacher Kühler und gerahmte Haube.',[1,.1,1]],
  ['prop-escort','Begleitjäger','XI','Langgestreckte Motorhaube und zwei abwerfbare Flügeltanks.',[1,.04,1,'pods']],
  ['prop-strike','Schlachtflugzeug','XI','Breite Flügel mit vier Außenlasten, niedrige gepanzerte Kabine.',[1,.18,1,'strike']],
  ['twin-fighter','Zweimotoriger Jäger','XI','Zwei schlanke Motorgondeln flankieren ein langes Glascockpit.',[2,.12,1]],
  ['twin-boom','Doppelrumpfjäger','XI','Mittlere Cockpitkanzel, zwei Leitwerksträger und verbindendes Höhenleitwerk.',[2,.03,1,'boom']],
  ['prop-medium-bomber','Mittlerer Bomber','XI','Zwei Kolbenmotoren, verglaste Bugkanzel und gestuftes Leitwerk.',[2,.1,1,'heavy']],
  ['prop-heavy-bomber','Fernbomber','XI','Vier Propellermotoren und mehrteiliger Rumpf mit Beobachtungskuppeln.',[4,.06,1,'heavy']],
  ['prop-strategic-bomber','Strategischer Propellerbomber','XI','Glatter Druckrumpf, verglaste Nase, vier große Propeller und hohe Seitenflosse.',[4,.15,1,'glass']],
  ['airborne-transport','Absetzflugzeug','XI','Hoch sitzender Frachtraum, seitliche Sprungtür und zwei Sternmotoren.',[2,.03,1,'cargo']],
  ['deck-prop','Trägerjäger','XI','Kompakter Sternmotor, klappbare Flügel und Fanghaken.',[1,.03,1,'navy']],
  ['deck-dive','Sturzkampfflugzeug','XI','Lange Tandemhaube, Bremsklappen und Fanghaken am Heck.',[1,.19,1,'navy']],
  ['jet-pioneer','Frühes Strahlflugzeug','XI','Zwei einzeln aufgehängte Strahltriebwerke und leicht gepfeilte Flügel.',[2,.23,1,'jet']],
  ['jet-intercept','Überschalljäger','XII','Zwei Triebwerke, gepfeilte Flächen und doppelte Seitenflosse.',[2,.6,1,'jet']],
  ['jet-support','Erdkampfflugzeug','XII','Gerade tiefe Flügel, hoch sitzende Hecktriebwerke und Außenlasten.',[2,.05,1,'support']],
  ['jet-deck','Trägerjet','XII','Breiter Mittelrumpf, Schwenkflügel und Fanghaken.',[2,.45,1,'deck']],
  ['jet-range','Strategischer Strahlbomber','XII','Langer schlanker Rumpf und vier Doppelgondeln unter stark gepfeilten Flügeln.',[8,.57,1,'range']],
  ['jet-stealth','Tarnkappenjäger','XII','Dunkle geknickte Tragflächen, flache Nase und geneigtes Doppelleitwerk.',[2,.78,1,'stealth']],
  ['jet-wing','Nurflügelbomber','XII','Breiter flacher Nurflügel mit gezackter Hinterkante und bündigen Einlässen.',[2,.68,1,'wing']],
  ['delta-air','Digitaler Abfangjäger','XIII','Kleiner Deltaflügel und kurze Vorflügel, ein Haupttriebwerk.',[1,.85,1,'delta']],
  ['delta-strike','Digitaler Jagdbomber','XIII','Doppeltriebwerk mit breitem Flügelansatz und geschlossenen Außenbehältern.',[2,.49,1,'delta']],
  ['delta-deck','Digitales Trägerflugzeug','XIII','Verstärktes Bugrad, tiefe Flügelwurzeln und hochklappbare Flügelspitzen.',[1,.54,1,'deck']],
  ['delta-bomber','Digitaler Schnellbomber','XIII','Langgezogener flacher Rumpf mit je zwei seitlichen Motoreinlässen.',[4,.91,1,'delta']],
  ['delta-heavy','Digitaler Großbomber','XIII','Breiter Nurflügel mit vier eingebetteten Antrieben und zentralem Frachtraum.',[4,.43,1,'wing']],
  ['nano-air','Nanojäger','XIV','Zugespitzte helle Schale mit schmaler Kabine und zwei flachen Düsen.',[2,1.08,1,'nano']],
  ['nano-strike','Nanojagdbomber','XIV','Breite geknickte Flächen und kleine außenliegende Triebwerksmodule.',[4,.64,1,'nano']],
  ['planetary-air','Atmosphärenjäger','XV','Hitzeverkleidung, hochgezogene Flügelenden und drei Schubgondeln.',[3,.83,1,'nano']],
])
series('Hubschrauber','heli',[
  ['rotor-assault','Kampfhubschrauber','XII','Gestufte Tandemkanzel, Stummelflügel und schwenkbare Bugoptik.'],
  ['rotor-support','Unterstützungshubschrauber','XII','Seitliche Türen, Waffenträger und breiter Kabinenboden.'],
  ['rotor-lift','Schwerer Transporthubschrauber','XII','Zwei Tandemrotoren über einem tonnenförmigen Frachtraum mit Heckrampe.'],
  ['rotor-sea','U-Boot-Jagdhubschrauber','XII','Schiffstauglicher Klapprotor, seitliche Schwimmer und Sensor unter dem Rumpf.'],
  ['rotor-scout','Digitaler Spähhubschrauber','XIII','Schmale Nase, Mastvisier und ummantelter Heckrotor.'],
  ['rotor-strike','Digitaler Kampfhubschrauber','XIII','Flacher gepanzerter Rumpf, seitliche Startbehälter und Sensorleiste.'],
  ['rotor-cargo','Digitaler Lufttransporter','XIII','Geräumige Transportzelle mit zwei schwenkbaren Rotoren an den Flügelenden.'],
  ['rotor-escort','Maritime Flugdrohne','XIV','Koaxialrotor und ausklappbarer Unterwassersensor am kabinenlosen Rumpf.'],
])
series('Seefahrt','galley',[
  ['copper-rammer','Rammgaleere','III','Ein Riemendeck, breites Rahsegel und niedriger bronzener Rammsporn.',[1,1]],
  ['copper-fire','Feuergaleere','III','Flacher Rumpf mit Brandschale am Bug und Lederblenden.',[1,1,'fire']],
  ['bronze-catapult','Wurfgaleere','IV','Hohe Bugplattform mit kleiner Wurfmaschine über zwei Ruderbänken.',[2,1,'cat']],
  ['bronze-galley','Große Feuergaleere','IV','Erhöhter Bug mit zwei Feuerschalen, Bronzezier und Schildreihe.',[2,1,'fire']],
  ['dark-trireme','Dreireiher','V','Drei gestaffelte Ruderbänke und zwei Masten über schmalem Deck.',[3,2]],
  ['dark-fire','Branddreireiher','V','Gedeckter Dreireiher mit abgesetzter Feuerplattform und hohem Heck.',[3,1,'fire']],
  ['medieval-fire','Schwere Brandgaleere','VI','Mehrere Riemendecks, zwei Segel und abgeschirmter Feuerkorb.',[3,2,'fire']],
  ['medieval-catapult','Schwere Wurfgaleere','VI','Große Lafette am Bug, erhöhtes Heckkastell und drei Riemendecks.',[3,2,'cat']],
])
series('Seefahrt','sail',[
  ['ocean-galleon','Schwere Galeone','VII','Hohes Heckkastell mit Galerie, zwei Batteriedecks und drei Masten.',[3,2]],
  ['ocean-fire','Brandgaleone','VII','Leichte zweimastige Galeone mit dicht gestauten Brandfässern.',[2,1,'fire']],
  ['line-ship','Linienschiff','VIII','Dreimastiger Breitseitensegler mit drei Reihen Stückpforten.',[3,3]],
  ['line-fire','Sprengsegler','VIII','Schlanker Rumpf mit Fassgestellen und reduziertem Rigg.',[3,1,'fire']],
  ['capital-sail','Großes Linienschiff','IX','Breites Mehrdeckschiff, umlaufende Heckgalerie und großes Segelpaket.',[3,4]],
  ['capital-fire','Schwerer Sprengsegler','IX','Dunkler Zweidecker mit niedrigen Ladeluken und Brandfässern.',[3,2,'fire']],
])
series('Seefahrt','ship',[
  ['steam-cruiser','Früher Kreuzer','VIII','Übergangsform mit schlankem Rumpf, niedrigem Brückenhaus und zwei Geschütztürmen.',[2,1]],
  ['heavy-cruiser','Flugabwehrkreuzer','X','Hoch aufragende Masten und gestaffelte Flakplattformen.',[3,2]],
  ['steam-dreadnought','Dampfschlachtschiff','X','Fünf schwere Turmgruppen und hohe Schornsteine über dem Mitteldeck.',[5,3]],
  ['fast-battleship','Schnelles Schlachtschiff','XI','Vier Zwillingstürme, breiter Aufbauturm und Bordkran.',[4,1]],
  ['guided-cruiser','Lenkwaffenkreuzer','XIII','Geschlossene Aufbauten, Flächenradar und eingelassene Startzellen.',[1,0]],
  ['guided-battleship','Digitales Großkampfschiff','XIII','Breiter Tarnrumpf, zwei flache Haupttürme und seitliche Sensorfelder.',[2,0]],
])
series('Seefahrt','carrier',[
  ['fleet-carrier','Flugzeugträger','XI','Holzbeplanktes gerades Flugdeck, Insel an Steuerbord und Flugzeugaufzüge.'],
  ['angle-carrier','Moderner Flugzeugträger','XIII','Abgewinkeltes Landedeck, Katapultschienen und Radarinsel.'],
])
series('Seefahrt','sub',[
  ['coastal-sub','Küsten-U-Boot','X','Schmaler Überwasserrumpf mit offenem Turm und Deckgeschütz.'],
  ['hunter-sub','Jagd-U-Boot','XII','Tropfenförmiger Druckkörper mit Tiefenrudern und Heckschraube.'],
  ['missile-sub','Raketen-U-Boot','XII','Langer erhöhter Rücken mit zwei Reihen Schachtdeckeln.'],
  ['silent-sub','Nano-Jagdboot','XIV','Kurzer stromlinienförmiger Rumpf mit Ringantrieb und X-Ruder.'],
  ['silent-missile-sub','Nano-Raketenboot','XIV','Breite Rumpfschale, flacher Sensorturm und verdeckte Schachtgruppen.'],
])
series('Infrastruktur','building',[
  ['garrison','Festung','II','Geschlossener Wehrhof mit erhöhtem Tor, vier Ecktürmen und Innenhof.'],
  ['palisade','Palisadenmodul','III','Gespitzte unregelmäßige Hölzer mit Querbalken und separatem Tor.'],
  ['market','Handelsmarkt','VIII','Gedeckte Handelsstände, Güterwaage und Warenballen um einen offenen Hof.'],
  ['airfield','Flugplatz','X','Modularer Hangar mit beweglichen Toren, Kontrollturm und Rollfeld.'],
  ['naval-yard','Marinewerft','X','Trockenbecken mit Portalbrücke, Laufkatze und seitlichen Werkhallen.'],
  ['tank-works','Panzerfabrik','X','Mehrschiffige Montagehalle mit Oberlichtern, Kränen und Schornsteinen.'],
  ['missile-base','Raketenbasis','XII','Befestigtes Silo mit geteiltem Deckel, Kontrollgebäude und Startmast.'],
  ['robot-works','Roboterfabrik','XIII','Hohe Montagezelle mit Greifarmen und vertikalen Wartungsstegen.'],
  ['robot-lab','Robotiklabor','XIII','Flaches Labor mit gläserner Versuchshalle, Rundkuppel und Leitungen.'],
  ['automated-farm','Roboterfarm','XV','Reihen verglaster Pflanzkammern, Schienen und fahrbare Erntebrücke.'],
])
series('Infrastruktur','turret',[
  ['fixed-flak','Flugabwehrstellung','X','Sockel auf Betonbett, frei schwenkbare Rohrlafette und Sandsackring.'],
  ['radar-flak','Radarflugabwehr','XIII','Getrennte Ortungsschüssel und Startbehälter auf erhöhtem Drehring.'],
  ['orbital-flak','Planetare Raketenabwehr','XV','Mehrere Röhrengruppen und Zielerfassung über einem gepanzerten Sockel.'],
  ['orbital-cannon','Raumgeschütz','XV','Drehbare beschichtete Doppelläufe mit Radiatorrippen auf schwerer Basis.'],
])
series('Raumfahrt','missile',[
  ['strategic-missile','Strategische Rakete','XII','Geschlossene mehrteilige Außenhülle mit konischem Bug und abgesetztem Heck.'],
  ['interceptor-missile','Abfangrakete','XV','Schlanke Außenhülle mit kontrastreichen Leitflächen und Sensorspitze.'],
])
series('Raumfahrt','satellite',[
  ['orbital-scout','Aufklärungssatellit','XIII','Goldfolienrumpf, zwei faltbare Solarflügel und große Beobachtungsoptik.'],
])
series('Raumfahrt','building',[
  ['space-dock','Weltraumhafen','XV','Landseitige Halle mit weit auskragenden Dockarmen und Wartungstürmen.'],
])
series('Raumfahrt','spacecraft',[
  ['space-corvette','Raumkorvette','XV','Schlanker Spindelrumpf, zwei Antriebsausleger und ein flacher Geschützturm.'],
  ['space-capital','Großkampfraumschiff','XV','Gepanzerter Rumpf mit gestaffelten Batterien und schwerer Hecksektion.'],
  ['space-carrier','Raumträger','XV','Langer offener Hangarkanal und seitliche Andockplätze für sechs Jäger.'],
  ['space-fighter','Raumjäger','XV','Kompakte Cockpitkapsel mit auskragenden Steuerdüsen für Trägerbetrieb.'],
  ['space-transport','Raumtransporter','XV','Druckkabine, ausfahrbare Rampe und zwei Reihen seitlicher Frachtmodule.'],
])
series('Raumfahrt','station',[
  ['orbital-station','Orbitalstation','XV','Segmentierter Ring mit Speichen, Andockknoten und drehbarem Wohnbereich.'],
])
series('Raumfahrt','meteor',[
  ['meteor-rock','Meteorit','XV','Unregelmäßiger Eisenstein mit Bruchflächen und dunkler Schmelzkruste.'],
])
// Optional set dressing for the original stories. Scenarios currently use
// ordinary game units, so these props introduce no new requirements at runtime.
series('Szenarien','prop',[
  ['aegean-tablet','Ägäis · Schrifttafel','III','Tonplatte mit eingedrückten Zählmarken, Siegel und Griffel.'],
  ['aegean-brazier','Ägäis · Signalfeuer','IV','Bronzene Feuerschale auf einem gemauerten Stufenpodest.'],
  ['weavers-loom','Marktflecken · Webstuhl','V','Holzrahmen mit Kettfäden, Tuchrolle und blauem Gewebe.'],
  ['weavers-cart','Marktflecken · Tuchwagen','V','Hölzerner Wagen mit Speichenrädern, Deichsel und verschnürten Tuchballen.'],
  ['salt-barrels','Ostsee · Salzlager','VI','Gruppierte Daubenfässer mit Eisenreifen und Salzsäcken.'],
  ['salt-barrier','Ostsee · Zollschranke','VI','Drehbarer farbig gebänderter Schlagbaum mit Gegengewicht.'],
  ['andes-bridge','Anden · Seilbrücke','V','Holzbohlen an durchhängenden Tragseilen zwischen Steinpfeilern.'],
  ['road-mile','Tiber · Meilenstein','III','Runder Steinpfeiler mit verwitterten Kerben auf rechteckigem Fuß.'],
  ['road-bridge','Tiber · Bogenbrücke','IV','Niedrige Steinbrücke mit zwei Bögen und seitlicher Brüstung.'],
  ['atoll-beacon','Lagune · Leuchtfeuer','X','Vernieteter Signalturm mit verglastem Laternenhaus und Wartungssteg.'],
  ['dawn-relay','Morgenröte · Funkrelais','XIII','Parabolspiegel auf drehbarer Gabel, mit Bodenstation und Kabelbrücke.'],
], 'web/stories.js')
