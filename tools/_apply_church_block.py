import pathlib

here = pathlib.Path(__file__).resolve().parent
p = here / 'build_eglise_saint_sauveur.py'
s = p.read_text(encoding='utf-8')
block = (here / '_church_block.txt').read_text(encoding='utf-8')
a = s.index('def build_tower():')
b = s.index('def build_apse():')
s = s[:a] + block + s[b:]
s = s.replace('build_tower()\n', 'build_facade()\n')
p.write_text(s, encoding='utf-8')
print('ok')
