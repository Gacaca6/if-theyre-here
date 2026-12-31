# The soundtrack: the narration, and a soft piano, telephone rings, paper and postmarks made here from scratch.
import json, os
import numpy as np, soundfile as sf
os.chdir(os.path.dirname(os.path.abspath(__file__)))
C = json.load(open('cues.json')); END = C['end']; SR = 48000; N = int(END * SR); S = dict(C['shots']); rng = np.random.default_rng(7)
voice, music, fx = np.zeros((N, 2)), np.zeros((N, 2)), np.zeros((N, 2))
def tt(d): return np.arange(int(d * SR)) / SR
def hz(m): return 440 * 2 ** ((m - 69) / 12)
def add(bus, at, x, g=1., pan=0.):
    i = int(at * SR)
    if i < 0 or i >= N: return
    x = x[:N - i]; a = (pan + 1) * np.pi / 4; bus[i:i + len(x)] += g * np.stack([x * np.cos(a), x * np.sin(a)], 1) * 1.3
def band(x, lo, hi):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(X * (1 / (1 + (f / hi) ** 4)) * (1 - 1 / (1 + (f / max(lo, 1)) ** 4)), len(x))
def key(m, d=5.):                       # a felt piano note
    t = tt(d); f = hz(m); x = sum(np.sin(2 * np.pi * f * n * np.sqrt(1 + .0004 * n * n) * t + n) * np.exp(-t * (.75 + .5 * n)) / n ** 1.9 for n in range(1, 7))
    x += band(rng.standard_normal(len(t)), 150, 900) * np.exp(-t * 60) * .25; return x * np.minimum(1, t / .006) * np.minimum(1, (d - t) / .4)
def ring(d=.8):                         # what the caller hears
    t = tt(d); return (np.sin(2 * np.pi * 400 * t) + np.sin(2 * np.pi * 450 * t)) * np.minimum(1, np.minimum(t, d - t) / .02) * ((t % .43) < .32)
def thud():
    t = tt(.4); return np.sin(2 * np.pi * (70 * t + 2.2 * (1 - np.exp(-t * 40)))) * np.exp(-t * 15) + band(rng.standard_normal(len(t)), 200, 1800) * np.exp(-t * 55) * .7
def tick():
    t = tt(.05); return band(rng.standard_normal(len(t)), 1200, 5200) * np.exp(-t * 160)
def paper(d=.55):
    t = tt(d); return band(rng.standard_normal(len(t)), 700, 5200) * np.sin(np.pi * np.clip(t / d, 0, 1) ** .6) ** 2

for id_, at in C['cues']:
    x, r = sf.read(f'audio/{id_}.wav'); n = int(len(x) * SR / r); add(voice, at, np.interp(np.arange(n) * r / SR, np.arange(len(x)), x) / 1.3 * np.sqrt(2))
# rings, one voice asking, twice
for i in range(4): add(fx, S['01'] + .25 + i * .95, ring(), .05, -.6 + i * .4)
for i in range(19): add(fx, S['01'] + 2.55 + i / 17, tick(), .10)
add(fx, S['02'], paper(.4), .10); add(fx, S['02'] + 1.45, paper(.8), .13, .3)
for i in range(4): add(fx, S['03'] + .85 + i * .42, thud(), .34, -.6 + i * .4)
for i in range(4): add(fx, S['08'] + 2.35 + i * .13, thud(), .24, -.1 + i * .15)
add(fx, S['09'] + .1, paper(.7), .10, .5); add(fx, S['10'] + .85, paper(.8), .16, -.2); add(fx, S['12'] + .1, paper(.7), .10, .5)
for i in range(26): add(fx, S['14'] + .7 + i / 26, tick(), .08)
add(fx, S['14'] + 2.2, thud(), .5)
for i in range(5): add(fx, S['15'] + i * .13, tick(), .14, -.5 + i * .25)
for at in C['clicks']: add(fx, at, tick(), .22)
# music: two notes and a held breath until the title, then it opens
def chord(at, notes, g=.07, gap=.16):
    for i, m in enumerate(notes): add(music, at + i * gap, key(m), g * (1 if i else 1.25), -.35 + .17 * i)
for at in np.arange(S['01'], S['03'] - 1, 3.1): chord(at, [38, 50, 57], .05, .22)
chord(S['03'], [38, 57, 62], .06); chord(S['03'] + 2.95, [43, 55, 62, 66], .08)
loop = [[38, 57, 62, 66, 69], [35, 54, 62, 66, 74], [43, 55, 62, 67, 71], [45, 57, 61, 64, 73]]
bars = np.arange(S['04'], S['11'] - 2.2, 3.4)
for i, at in enumerate(bars):
    if abs(at - (S['10'] + .95)) < 1.6: continue
    chord(at, loop[i % 4], .055, .2)
chord(S['10'] + .95, [31, 43, 59, 62, 66, 71, 74, 78], .10, .09)
for at in np.arange(S['11'], S['13'] - 1.5, 3.6): chord(at, [35, 47, 54, 62], .055, .28)
for i, at in enumerate(np.arange(S['13'], END - 5.6, 3.4)): chord(at, loop[i % 4], .055, .2)
chord(END - 5.4, [43, 55, 62, 66, 71], .07, .14); chord(END - 3.3, [38, 50, 57, 62, 66, 74], .085, .12)
wet = np.zeros_like(music)                # a small room
for d, g in ((.031, .32), (.047, .27), (.083, .2), (.127, .14), (.19, .1), (.27, .07)):
    k = int(d * SR); wet[k:] += music[:-k, ::-1] * g
music += wet
t = np.arange(N) / SR; env = np.convolve(np.abs(voice).max(1), np.ones(9600) / 9600, 'same'); duck = 1 - .4 * np.clip(env / .04, 0, 1)
mix = voice * (.80 / np.abs(voice).max()) + (music * .95 + fx) * duck[:, None]; mix *= np.minimum(1, np.minimum(t / .15, (END - t) / 1.6))[:, None]
sf.write('mix.wav', np.tanh(mix * 1.05) * .92, SR); print('mix', round(END, 1), 's, peak', round(float(np.abs(mix).max()), 2))
def stamp(s): return f'{int(s // 3600):02}:{int(s // 60 % 60):02}:{int(s % 60):02},{int(s * 1000 % 1000):03}'
open('film.srt', 'w', encoding='utf8').write('\n'.join(f'{i}\n{stamp(a)} --> {stamp(b)}\n{p}\n' for i, (a, b, p) in enumerate(C['caps'], 1)))
