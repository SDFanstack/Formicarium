"""Convierte dist/index.html en el formato de página publicable (sin esqueleto HTML)."""
import re, sys
t = open('dist/index.html', encoding='utf-8').read()
scripts = [m for m in re.finditer(r'<script type="module"[^>]*>(.*?)</script>', t, re.S)]
styles = [m for m in re.finditer(r'<style[^>]*>(.*?)</style>', t, re.S)]
head_end = scripts[0].end()
body = t[t.index('<header>', head_end):t.rindex('</body>')]
out = '<title>Formicarium</title>\n<style>' + styles[-1].group(1) + '</style>\n' + body + '\n<script type="module">' + scripts[0].group(1) + '</script>\n'
open(sys.argv[1], 'w', encoding='utf-8').write(out)
