"""Prépare la copie du site publiée sur claude.ai (artifact « Lac de Cazaux-Sanguinet 3D »).

    python tools/prepare_online.py <dossier_de_sortie>

1. Construit le site avec des chemins relatifs (vite --base ./) : claude.ai le sert dans un sous-dossier, les chemins
   absolus /assets/ et /data/ y restaient bloqués sur l'écran de chargement.
2. Ajoute aux 5 pages un petit script qui rend relatives les requêtes /data/… et /models/… et ajoute « .wasm » aux
   fichiers .bin et .glb (claude.ai ne sert pas ces deux types ; ils y sont publiés sous le nom .wasm).
3. Écrit <sortie>/publish_pages.json : les pages et scripts à envoyer (les données et modèles déjà en ligne restent).
   Pour une première publication complète, utiliser aussi publish_data.json (données et modèles, dossier dist/).
"""
import json
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.abspath(sys.argv[1])
PAGES = ['index.html', 'ports.html', 'sanguinet.html', 'gourgue.html', 'caton.html']
SHIM = ("<script>/* Publication claude.ai : chemins relatifs (le site est servi dans un sous-dossier) ; les .bin et "
        ".glb y sont servis sous le nom .wasm (format binaire accepté) */"
        "(()=>{const f=window.fetch.bind(window);window.fetch=(u,o)=>{if(typeof u==='string'){"
        "if(u.startsWith('/')&&!u.startsWith('//'))u='.'+u;const p=u.split('?')[0];"
        # aucune version .gz en ligne : réponse 404 immédiate, sans requête réseau perdue
        "if(/\\.gz$/.test(p))return Promise.resolve(new Response(null,{status:404}));"
        "if(/\\.(bin|glb)$/.test(p))u=u+'.wasm';}return f(u,o);};})();</script>")

subprocess.run(f'npx vite build --base ./ --outDir "{OUT}" --emptyOutDir', cwd=ROOT, shell=True, check=True)

for p in PAGES:
    path = os.path.join(OUT, p)
    s = open(path, encoding='utf-8').read()
    if 'Publication claude.ai' not in s:
        i = s.index('<script type="module"')
        s = s[:i] + SHIM + '\n' + s[i:]
        open(path, 'w', encoding='utf-8').write(s)

pages = {f'assets/{f}': f'assets/{f}' for f in os.listdir(os.path.join(OUT, 'assets'))}
for p in PAGES[1:]:
    pages[p] = p
json.dump(pages, open(os.path.join(OUT, 'publish_pages.json'), 'w'))
print(f'{len(pages)} fichiers à publier (pages et scripts) ; page principale : {os.path.join(OUT, "index.html")}')
