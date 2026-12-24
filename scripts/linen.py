# Writes the two linen textures (light page, navy cover) into index.html as CSS variables.
# Run: python3 scripts/linen.py   then npm run build.
import re, urllib.parse, sys, os
def tile(rgb, k, off):
    def f(id, bf, seed): return (f"<filter id='{id}' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='{bf}' numOctaves='2' seed='{seed}' stitchTiles='stitch'/>"
        f"<feColorMatrix values='0 0 0 0 {rgb[0]}  0 0 0 0 {rgb[1]}  0 0 0 0 {rgb[2]}  {k} 0 0 0 {off}'/></filter>")
    svg = f"<svg xmlns='http://www.w3.org/2000/svg' width='300' height='300'>{f('h','0.01 1.1',4)}{f('v','1.1 0.01',9)}<rect width='300' height='300' filter='url(#h)'/><rect width='300' height='300' filter='url(#v)'/></svg>"
    return 'url("data:image/svg+xml,' + urllib.parse.quote(svg, safe="/:=' ") + '")'
LIGHT = tile((0.42, 0.34, 0.20), float(os.environ.get('LK', 0.36)), float(os.environ.get('LO', -0.1)))
DARK = tile((0.95, 0.88, 0.72), float(os.environ.get('DK', 0.2)), float(os.environ.get('DO', -0.06)))
p = os.path.join(os.path.dirname(__file__), '..', 'index.html'); s = open(p).read()
s, n = re.subn(r'--linen:url\("[^"]*"\);--linen-dark:url\("[^"]*"\);', lambda m: f'--linen:{LIGHT};--linen-dark:{DARK};', s)
assert n == 1; open(p, 'w').write(s)
