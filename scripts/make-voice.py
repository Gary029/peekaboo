"""Records Boo's voice with Kokoro-82M (Apache-2.0, runs on this computer): public/voice/*.mp3 and index.json. Recordings that exist are kept.
Needs: pip install kokoro-onnx soundfile, FFmpeg, and the two model files. Usage: npm run voice -- <kokoro-v1.0.onnx> <voices-v1.0.bin> [voice] [--again]"""
import json, pathlib, re, subprocess, sys, tempfile
import numpy as np
from kokoro_onnx import Kokoro

root = pathlib.Path(__file__).resolve().parent.parent
args, again = [a for a in sys.argv[1:] if a != '--again'], '--again' in sys.argv
voice, HIGHER = args[2] if len(args) > 2 else 'af_bella', 1.12  # a little higher, because Boo is small
out = root / 'public/voice'; out.mkdir(exist_ok=True)
with tempfile.TemporaryDirectory() as t:
    f = pathlib.Path(t) / 'lines.json'
    subprocess.run(['node', str(root / 'pipeline/voice-lines.ts'), str(f)], check=True)
    lines = json.loads(f.read_text(encoding='utf8'))


def readable(s):
    """Names are written for the eye. This writes them for the ear."""
    s = re.sub(r'\bA(?= [A-Z]|[!.])', 'Eigh', s)  # the site, not the word "a"
    s = re.sub(r'\bmarceline\b', 'marsaleen', s)
    s = re.sub(r'\bmay2\b', 'may two', s).replace('(Sewer)', 'Sewer').replace(' (', ', ').replace(')', '')
    return re.sub(r'\b[A-Za-z]*[a-z]+[A-Z]+[a-z]*\b|\b[A-Z]{2,}[a-z]?[A-Z]*\b', lambda m: m[0].capitalize(), s)


def main():
    k = Kokoro(args[0], args[1])
    for n, l in enumerate(lines):
        to = out / f"{l['id']}.mp3"
        if to.exists() and not again: continue
        a, rate = k.create(readable(l['text']), voice=voice, speed=1.08)
        loud = np.flatnonzero(np.abs(a) > 0.01)  # no silence at the ends, so that pieces join well
        a = a[max(0, loud[0] - 400):loud[-1] + 1200].astype(np.float32)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(int(rate * HIGHER)), '-ac', '1', '-i', '-', '-af',
                        'aresample=24000,volume=1.6,alimiter=limit=0.9,afade=t=in:d=0.01', '-b:a', '32k', '-write_xing', '1', str(to)], input=a.tobytes(), check=True)
        if n % 100 == 0: print(n, 'of', len(lines), flush=True)
    ids = {l['id'] for l in lines}
    for f in out.glob('*.mp3'):
        if f.stem not in ids: f.unlink()
    (out / 'index.json').write_text(json.dumps(sorted(ids)), encoding='utf8')
    print('done', len(ids), sum(f.stat().st_size for f in out.glob('*.mp3')) // 1024, 'KB')


if __name__ == '__main__': main()
