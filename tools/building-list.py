"""Generate the building-only CSV and offline gallery from the public model archive."""
import csv
import json
import re
import subprocess
from html import escape
from pathlib import Path

root = Path(__file__).resolve().parents[1]
folder = root / 'docs/modelle'
doc = (folder / 'gebaeude.md').read_text()
roman = '– I II III IV V VI VII VIII IX X XI XII XIII XIV XV'.split()
ages = re.findall(r'^\| ([IVX]+) · (.*?) \|', doc, re.M)
assert [n for n, _ in ages] == roman[1:]


def span(label):
    parts = label.split('–')
    return range(roman.index(parts[0]), roman.index(parts[-1]) + 1)


def check_game():
    code = """import {inventory} from './tools/check-models.mjs'
    console.log(JSON.stringify(['EE','AoC'].map(p=>Object.fromEntries(inventory(p).objects
      .filter(x=>x.kind==='building').map(x=>[x.id,x.epochs])))))"""
    return json.loads(subprocess.check_output(
        ['node', '--input-type=module', '-e', code], cwd=root))


game, expansion = check_game()
with (folder / 'modelle.csv').open(encoding='utf-8-sig') as source:
    catalog = list(csv.DictReader(source, delimiter=';'))
entries = []
covered = set()
cards = []
for title, image, label, details in re.findall(
        r'^\| \[([^\]]+)\]\(((?:live|needs)/[^)]+)\) \| (\S+) \| (.+?) \|$', doc, re.M):
    ref = next(r for r in catalog if r['Bild'].endswith('/' + image))
    live = image.startswith('live/')
    key = ref['Basis'] if live else ref['ID']
    if live:
        covered.add(key)
        assert list(span(label)) == expansion[key], key
        assert [i for i in span(label) if i <= 14] == game[key], key
        views = [r for r in catalog if r['Gruppe'] in ('Befestigungen', 'Gebäude', 'Weltwunder')
                 and r['Basis'] == key]
        assert set(span(label)) == {i for r in views for i in span(r['Epoche'])}, key
    else:
        views = [ref]
        assert label == ref['Epoche'], key
    status = 'Spielkatalog' if live else 'GLB im Archiv' if key == 'market' else 'Entwurf'
    for r in views:
        path = r['Bild'].split('/docs/modelle/')[1]
        assert (folder / path).is_file(), path
        period = span(r['Epoche'])
        hint = details
        if key == 'town' and min(period) == 12:
            size = '8 × 5 m' if r['ID'].endswith('-continental') else '4,34 × 3,10 m'
            hint = f'{size}, Tor 1,80 × 2,20 m, Solardach mit Funkmast (XII–XIII), Radarkuppel (XIV) oder Satellitenschüssel (XV)'
        dims = [r[col] if live else '' for col in ('Breite X', 'Höhe Y', 'Tiefe Z')]
        entries.append([title, key, status, r['Gruppe'], r['Epoche'], min(period), max(period),
                        r['ID'], *dims, r['Zieldatei'], r['Bild'], hint])
        cards.append(f"""<article data-group="{status}" data-start="{min(period)}" data-end="{max(period)}">
<a href="{escape(path)}"><img loading="lazy" src="{escape(path)}" alt="{escape(title)}"></a>
<p>{status} · {r['Epoche']}</p><h2>{escape(title)}</h2>
<code>{escape(r['ID'])}</code><p>{escape(hint)}</p></article>""")
assert covered == set(expansion) == set(game)
assert len(entries) == len(set(row[7] for row in entries))
with (folder / 'gebaeude.csv').open('w', encoding='utf-8-sig', newline='') as target:
    writer = csv.writer(target, delimiter=';', lineterminator='\n')
    writer.writerow(['Gebäude', 'Typ-ID', 'Stand', 'Gruppe', 'Epoche / Entwurfszeitraum',
                     'Von', 'Bis', 'Modell-ID', 'Bildmodell X (m)', 'Bildmodell Y (m)',
                     'Bildmodell Z (m)', 'Zieldatei', 'Bild-URL', 'Modellhinweis'])
    writer.writerows(entries)

options = ''.join(f'<option value="{i}">{n} · {escape(name)}</option>'
                  for i, (n, name) in enumerate(ages, 1))
template = """<!doctype html>
<html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Dawn to Orbit · Gebäudekatalog</title>
<style>
*{box-sizing:border-box}body{margin:auto;max-width:1550px;background:#0e1a20;color:#efeee5;font:16px/1.45 system-ui;padding:3vw}
h1,h2{font-family:Georgia,serif;margin:0}h1{font-size:clamp(2rem,4vw,4rem)}h2{font-size:1.35rem}
p{margin:.65em 0}a,code,article p:first-of-type,output{color:#ebc58b}
header{display:flex;flex-wrap:wrap;align-items:center;gap:.7em;padding:1em 0}
input,select{padding:.68em;border-radius:6px;border:1px solid #6c888b;background:#183338;color:inherit;font:inherit;max-width:100%}
main{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(255px,100%),1fr));gap:1em}
article{background:#192b32;border-radius:10px;padding:1em}img{width:100%;aspect-ratio:1;object-fit:contain;border-radius:5px}
code{overflow-wrap:anywhere}article p:last-child{color:#c3d6d5;font-size:.94rem}
</style>
<body><p>DAWN TO ORBIT · MODELLARCHIV</p><h1>Gebäude der 15 Epochen</h1>
<p>Eine Karte pro Ansicht. Bei Entwürfen und Archivmodellen bezeichnet die Epoche den Gestaltungsvorschlag.
Klick aufs Bild öffnet die volle Auflösung.</p>
<a href="gebaeude.csv" download>CSV herunterladen</a> · <a href="gebaeude.md">Produktionsplan</a>
<header><input id="query" type="search" aria-label="Suche" placeholder="Gebäude oder Modell-ID">
<select id="age" aria-label="Epoche"><option value="0">Alle Epochen</option>OPTIONS</select>
<select id="state" aria-label="Stand"><option value="">Alle Produktionsstände</option>
<option>Spielkatalog</option><option>Entwurf</option><option>GLB im Archiv</option></select>
<output aria-live="polite"></output></header>
<main>CARDS</main>
<script>
const [query,age,state]=document.querySelectorAll('header input, header select')
const cards=[...document.querySelectorAll('article')]
function filter(){
  let count=0
  for(const card of cards){
    const {start,end,group}=card.dataset
    card.hidden=(+age.value>0&&(+age.value<+start||+age.value>+end))||
      (!!state.value&&group!==state.value)||!card.textContent.toLowerCase().includes(query.value.toLowerCase().trim())
    if(!card.hidden)count++
  }
  document.querySelector('output').textContent=count+' von '+cards.length+' Ansichten'
}
for(const field of [query,age,state])field.addEventListener('input',filter)
filter()
</script></body></html>
"""
(folder / 'gebaeude.html').write_text(template.replace('OPTIONS', options).replace('CARDS', '\n'.join(cards)))
print(len(covered), 'Gebäudetypen im Spielkatalog,', len(entries), 'Ansichten insgesamt')
