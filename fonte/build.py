#!/usr/bin/env python3
"""Junta tudo (HTML, JS, imagens e sons) em um unico arquivo dist/index.html."""
import base64, json, os, sys
here = os.path.dirname(os.path.abspath(__file__))

def b64(path, mime):
    with open(os.path.join(here, path), 'rb') as f:
        return f'data:{mime};base64,' + base64.b64encode(f.read()).decode()

assets = {
    'heroine': b64('assets/heroine.png', 'image/png'),
    'eggward': b64('assets/eggward.png', 'image/png'),
    'eggRegion': json.load(open(os.path.join(here, 'assets/egg_region.json'))),
    'audio': {k: b64(f'audio/{k}.mp3', 'audio/mpeg') for k in ['hurt', 'correct', 'lose', 'win', 'start']},
}
html = open(os.path.join(here, 'index.src.html'), encoding='utf-8').read()
read = lambda n: open(os.path.join(here, n), encoding='utf-8').read()
html = html.replace('<!--ASSETS-->', '<script>window.KB_ASSETS=' + json.dumps(assets) + ';</script>')
js = '\n'.join(read(n) for n in ['jamo.js', 'recognizer.js', 'game.js'])
html = html.replace('<!--JS-->', '<script>\n' + js + '\n</script>')
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, 'dist', 'index.html')
os.makedirs(os.path.dirname(out), exist_ok=True)
open(out, 'w', encoding='utf-8').write(html)
print('OK', out, round(os.path.getsize(out) / 1024), 'KB')
