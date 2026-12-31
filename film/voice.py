# Speaks every line of script.json with Kokoro, an open voice model. usage: voice.py [id ...]
import json, os, sys
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
os.chdir(os.path.dirname(os.path.abspath(__file__))); os.makedirs('audio', exist_ok=True)
h = os.environ.get('KOKORO', os.path.expanduser('~/.cache/hyperframes/tts'))
k = Kokoro(h + '/models/kokoro-v1.0.onnx', h + '/voices/voices-v1.0.bin')
out = {}
for id, text in json.load(open('script.json', encoding='utf8')):
    p = f'audio/{id}.wav'
    if len(sys.argv) == 1 or id in sys.argv[1:]:
        said = text.replace('Danilo', 'Daneelo').replace('Jelena', 'Yelena')
        a, sr = k.create(said, voice='bf_emma', speed=0.95, lang='en-gb')
        loud = np.where(np.abs(a) > 0.008)[0]; a = a[max(0, loud[0] - 400): loud[-1] + 1800]
        sf.write(p, a, sr)
    out[id] = round(sf.info(p).duration, 2); print(id, out[id], flush=True)
json.dump(out, open('audio/durations.json', 'w')); print('total', round(sum(out.values()), 1))
