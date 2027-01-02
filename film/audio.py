# Soundtracks for the two promo films, synthesised from scratch. python3 film/audio.py main out.wav
import sys, numpy as np
from scipy.signal import fftconvolve, lfilter, butter
SR = 48000; rng = np.random.default_rng(7)
def T(d): return np.arange(int(d * SR)) / SR
def env(d, a=.002, k=6): t = T(d); return np.minimum(t / a, 1) * np.exp(-t * k)
def lp(x, f): b, a = butter(2, f / (SR / 2)); return lfilter(b, a, x)
def hp(x, f): b, a = butter(2, f / (SR / 2), 'high'); return lfilter(b, a, x)
def bp(x, lo, hi): b, a = butter(2, [lo / (SR / 2), hi / (SR / 2)], 'band'); return lfilter(b, a, x)
def sweep(d, f0, f1, curve=1): t = T(d); f = f0 * (f1 / f0) ** ((t / d) ** curve); return np.sin(2 * np.pi * np.cumsum(f) / SR)
def kick(v=1): d = .32; return v * (sweep(d, 150, 42, .35) * env(d, .001, 11) + .3 * hp(rng.standard_normal(int(d * SR)), 3000) * env(d, .0005, 90))
def clap(v=1): d = .22; n = bp(rng.standard_normal(int(d * SR)), 900, 5000); e = env(d, .001, 22) + .6 * np.roll(env(d, .001, 60), 500) + .5 * np.roll(env(d, .001, 60), 1100); return v * .5 * n * e
def hat(v=1, d=.05): return v * .22 * hp(rng.standard_normal(int(d * SR)), 7500) * env(d, .0005, 70)
def saw(f, d, det=0): t = T(d); return 2 * ((t * f * (1 + det)) % 1) - 1
def bass(f, d, v=1, drive=1): x = saw(f, d) + .6 * np.sin(2 * np.pi * f * T(d)); return v * .5 * np.tanh(drive * lp(x, 300 + 500 * drive)) * np.minimum(T(d) / .004, 1) * np.exp(-T(d) * 3 / d) 
def pluck(f, d=.22, v=1): return v * .16 * lp(saw(f, d) + saw(f, d, .006), 2600) * env(d, .002, 14)
def blip(f, d=.09, v=1): return v * .3 * np.sin(2 * np.pi * f * T(d)) * env(d, .002, 30)
def tick(v=1): f = rng.uniform(2200, 3400); d = .018; return v * .16 * (np.sin(2 * np.pi * f * T(d)) + .5 * rng.standard_normal(int(d * SR))) * env(d, .0005, 220)
def click(): return np.concatenate([blip(1800, .03, .9), np.zeros(1400), blip(2600, .05, .9)])
def whoosh(d, lo=300, hi=6000, v=1, rev=False): n = rng.standard_normal(int(d * SR)); t = T(d) / d; c = lo * (hi / lo) ** (np.sin(np.pi * t) if not rev else t); y = np.zeros_like(n); s = 0.
def whoosh(d, lo=300, hi=6000, v=1, rise=False):
  n = rng.standard_normal(int(d * SR)); t = T(d) / d; c = lo * (hi / lo) ** (t if rise else np.sin(np.pi * t)); a = 1 - np.exp(-2 * np.pi * c / SR); y = np.empty_like(n); s = 0.
  for i in range(len(n)): s += a[i] * (n[i] - s); y[i] = s
  e = t ** 2 if rise else np.sin(np.pi * t) ** 1.5
  return v * .9 * hp(y, 150) * e
def impact(v=1, d=1.6): return v * (.9 * sweep(d, 70, 30, .4) * env(d, .002, 3.2) + .5 * lp(rng.standard_normal(int(d * SR)), 900) * env(d, .001, 9) + .25 * hp(rng.standard_normal(int(d * SR)), 4000) * env(d, .001, 5))
def thud(v=1, f=80): d = .5; return v * (sweep(d, f * 1.6, f * .6, .4) * env(d, .001, 9) + .2 * lp(rng.standard_normal(int(d * SR)), 1500) * env(d, .001, 30))
def riser(d, v=1): return v * (.5 * whoosh(d, 200, 9000, 1, True) + .12 * sweep(d, 220, 1760, 1.6) * (T(d) / d) ** 2)
def pad(freqs, d, v=1): t = T(d); x = sum(saw(f, d, dt) for f in freqs for dt in (-.004, 0, .005)); return v * .05 * lp(x, 1400) * np.minimum(t / .6, 1) * np.minimum((d - t) / 1.2, 1)
def glitch(d=.2, v=1): n = int(d * SR); x = np.sign(np.sin(2 * np.pi * rng.choice([90, 180, 720, 1440, 2880], n // 600 + 1).repeat(600)[:n] * T(d))) * (rng.random(n // 600 + 1).repeat(600)[:n] > .35); return v * .25 * x * env(d, .001, 6)
N = lambda name: 440 * 2 ** ((dict(C=-9, D=-7, E=-5, F=-4, G=-2, A=0, B=2)[name[0]] + (1 if '#' in name else 0)) / 12 + int(name[-1]) - 4)

class Mix:
  def __init__(s, d): s.dry = np.zeros((int(d * SR) + SR * 3, 2)); s.wet = np.zeros_like(s.dry); s.d = d
  def add(s, t, x, pan=0, rev=.15):
    i = int(t * SR); x = x[:len(s.dry) - i]; l, r = np.sqrt(.5 * (1 - pan)), np.sqrt(.5 * (1 + pan)); st = np.stack([x * l, x * r], 1) * 1.414; s.dry[i:i + len(x)] += st; s.wet[i:i + len(x)] += st * rev
  def out(s, path, fade=.35):
    ir = lambda: rng.standard_normal(int(1.8 * SR)) * np.exp(-T(1.8) * 3.4) * .06; wet = np.stack([fftconvolve(s.wet[:, 0], ir())[:len(s.dry)], fftconvolve(s.wet[:, 1], ir())[:len(s.dry)]], 1)
    y = (s.dry + hp(wet.T, 200).T)[:int(s.d * SR)]; y *= 1 / np.max(np.abs(y)) * 1.6; y = np.tanh(y) * .97; n = int(fade * SR); y[-n:] *= np.linspace(1, 0, n)[:, None]
    import wave; w = wave.open(path, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((y * 32767).astype('<i2').tobytes()); w.close()

def main(path):
  B = .5; m = Mix(21); b = lambda k: k * B
  m.add(b(0) + .07, thud(1, 70), rev=.4); m.add(b(1) + .07, thud(1, 95), rev=.4); m.add(b(3.25), whoosh(.45, 300, 7000), rev=.3)
  m.add(b(4), pad([N('A2'), N('E3'), N('A3')], 3.2, .8), rev=.5)
  for i in range(44): m.add(b(4.4) + i * (1.5 / 44), tick(), pan=rng.uniform(-.3, .3), rev=.05)
  m.add(b(7.6), riser(1.15, .55), rev=.3); m.add(b(9), click(), rev=.2); m.add(b(9.15), whoosh(.42, 500, 9000, .9, True), rev=.3); m.add(b(10), impact(.8), rev=.4)
  for k in range(10, 14):  # build: sparse beat while the code streams
    m.add(b(k), kick(.9), rev=.03)
    for e in range(2): m.add(b(k + e * .5), bass(N('A1'), .22, .8), rev=0); m.add(b(k + .25 + e * .5), hat(.7), pan=.3, rev=.05)
  for i in range(6): m.add((154 + i * 46 / 6) / 30, blip(N(['A4', 'C5', 'D5', 'E5', 'G5', 'A5'][i]), .12), pan=.4, rev=.4)
  for i in range(90): m.add(b(10) + i * .021, tick(.35), pan=-.5, rev=.02)
  m.add(b(13), riser(.5, .6), rev=.3); m.add(b(14), impact(1), rev=.5)
  roots = ['A1', 'C2', 'D2', 'F1', 'E2']; chords = [['A3', 'C4', 'E4'], ['C4', 'E4', 'G4'], ['D4', 'F4', 'A4'], ['F3', 'A3', 'C4'], ['E4', 'G4', 'B4']]
  for k in range(14, 24):
    w = (k - 14) // 2; m.add(b(k), kick(1), rev=.03)
    if k % 2: m.add(b(k), clap(.9), rev=.25)
    for e in range(4): m.add(b(k + e * .25), hat(.5 + .4 * (e % 2), .04 + .05 * (e == 2)), pan=.35 if e % 2 else -.2, rev=.05); m.add(b(k + e * .25), pluck(N(chords[w][(e + k) % 3]) * (2 if e == 3 else 1), .2, .9), pan=-.4 + .27 * e, rev=.35)
    for e in range(2): m.add(b(k + e * .5), bass(N(roots[w]), .23, .9, 1.4), rev=0)
  m.add(b(15.8), whoosh(.42, 400, 8000, .8), pan=-.3, rev=.3); m.add(b(17.85), whoosh(.3, 2000, 12000, .7, True), rev=.4); m.add(b(18), blip(1760, .3, .5), rev=.6)
  m.add(b(19.85), whoosh(.5, 200, 5000, .9), pan=.3, rev=.3); m.add(b(21.8), whoosh(.6, 800, 6000, .6), rev=.5)
  for i, f in enumerate([60, 52, 44]): m.add(b(24 + i) , impact(.9 + .15 * i, 1.2 + .5 * i), rev=.5); m.add(b(24 + i), thud(.9, f + 30), rev=.3)
  m.add(b(27.35), whoosh(.38, 300, 9000, .7, True), rev=.3)
  for k in range(28, 32):
    m.add(b(k), kick(.8), rev=.03)
    for e in range(4): m.add(b(k + e * .25), bass(N('A1'), .11, .7), rev=0); m.add(b(k + e * .25), pluck(N(['A3', 'E4', 'A4', 'C5'][e]) * (1 + (k - 28) * .0), .16, .6 + .1 * (k - 28)), pan=.3 * (-1) ** e, rev=.3)
  for i, v in enumerate([.25, .5, .75, 1]): m.add(b(28.8 + 2.7 * v), blip(N(['E5', 'G5', 'A5', 'C6'][i]), .3, .9), rev=.6); m.add(b(28.8 + 2.7 * v), hat(1.2, .1), rev=.3)
  m.add(b(28.5), riser(1.75, .45), rev=.3); m.add(b(32), whoosh(.5, 6000, 200, .9, True)[::-1] * 0 + whoosh(.5, 200, 7000, .9, True), rev=.4)
  m.add(b(33), impact(1.1, 2), rev=.6); m.add(b(33), pad([N('A3'), N('C4'), N('E4'), N('B4')], 1.4, 1.2), rev=.6)
  m.add(b(34.5), thud(1, 60), rev=.5); m.add(b(34.5), pad([N('A2'), N('E3'), N('A3'), N('C4'), N('B4')], 3.6, 1.1), rev=.6)
  for i in range(32): m.add(17.85 + i * 1.1 / 30, tick(.9), pan=rng.uniform(-.2, .2), rev=.1)
  m.add(19.3, blip(N('A5'), .25, .8), rev=.6); m.add(19.3, blip(N('E6'), .3, .5), rev=.6)
  m.out(path, .45)

def teaser(path):
  B = .4; m = Mix(9.6); b = lambda k: k * B
  m.add(0, pad([N('D2'), N('A2'), N('D3')], 2.2, 1.1), rev=.5)
  for i in range(36): m.add(.2 + i * (1.16 / 36), tick(), pan=rng.uniform(-.3, .3), rev=.05)
  m.add(1.05, riser(.95, .6), rev=.3); m.add(1.72, click(), rev=.2)
  notes = ['D2', 'F2', 'G2', 'A#1', 'D2']
  for i in range(5):
    t = 2 + i * .8; m.add(t, kick(1.1), rev=.04); m.add(t, bass(N(notes[i]), .6, 1, 3), rev=.1); m.add(t + .4, clap(1), rev=.3); m.add(t + .6, kick(.7), rev=.03)
    for e in range(4): m.add(t + e * .2, hat(.6 + .4 * (e % 2), .03 + .06 * (e == 3)), pan=.3 * (-1) ** e, rev=.05)
    m.add(t + .3, bass(N(notes[i]) * 2, .12, .5, 3), rev=.1); m.add(t + .7, bass(N(notes[i]) * 1.5, .1, .5, 3), rev=.1)
  m.add(2, impact(1, 1.4), rev=.5)
  for e in range(9): m.add(2.8 + e * .028, tick(1.3), pan=-.6 + e * .15, rev=.1)
  m.add(3.55, whoosh(.3, 300, 9000, .9, True), rev=.3); m.add(4.4, glitch(.17, 1), rev=.1); m.add(5.15, whoosh(.32, 500, 7000, .9), rev=.3); m.add(5.2, blip(N('D5'), .4, .5), rev=.7)
  m.add(5.9, whoosh(.12, 3000, 12000, .6, True), rev=.3)
  m.add(6 + 1 / 30, thud(1.1, 75), rev=.45); m.add(6.4 + 1 / 30, thud(1.2, 100), rev=.45); m.add(6.4 + 1 / 30, impact(.5, .8), rev=.4); m.add(6.93, whoosh(.32, 300, 8000, .9), rev=.3)
  m.add(7.2, impact(1.1, 2), rev=.6); m.add(7.2, pad([N('D2'), N('A2'), N('D3'), N('F3'), N('E4')], 2.4, 1.2), rev=.6)
  for i in range(15): m.add(7.8 + i * 1.1 / 30, tick(.9), rev=.1)
  m.add(8.77, blip(N('D5'), .25, .8), rev=.6); m.add(8.77, blip(N('A5'), .3, .5), rev=.6)
  m.out(path, .4)
def bell(f, d=.5, v=1): t = T(d); return v * .22 * (np.sin(2 * np.pi * f * t) + .4 * np.sin(2 * np.pi * f * 2.01 * t) + .15 * np.sin(2 * np.pi * f * 3.9 * t)) * env(d, .002, 7)
def tom(f, v=1): d = .35; return v * .8 * sweep(d, f * 1.5, f, .3) * env(d, .002, 10)
def endcard(m, t, n_chars):
  m.add(t, impact(1.1, 2), rev=.6); m.add(t, pad([N('E2'), N('B2'), N('E3'), N('G3'), N('F#4')], 2.4, 1.1), rev=.6)
  for i in range(int(n_chars * 1.1)): m.add(t + .6 + i / 30, tick(.9), pan=rng.uniform(-.2, .2), rev=.1)
  p = t + .6 + n_chars * 1.1 / 30 + .2; m.add(p, bell(N('E5'), .5, 1.2), rev=.6); m.add(p, bell(N('B5'), .6, .8), rev=.6)
def worlds(path):
  m = Mix(9); m.add(.07, thud(1, 80), rev=.4); notes = ['E2', 'G2', 'A2', 'B2', 'D3']; arp = [['E4', 'G4', 'B4'], ['G4', 'B4', 'D5'], ['A4', 'C5', 'E5'], ['B4', 'D5', 'F#5'], ['D5', 'F#5', 'A5']]
  fx = [lambda: whoosh(.35, 200, 3000, .9), lambda: whoosh(.4, 400, 9000, .8, True), lambda: np.concatenate([tick(1.4) for _ in range(8)] ), lambda: whoosh(.35, 6000, 300, .9), lambda: whoosh(.3, 1500, 11000, .8, True)]
  for i in range(5):
    t = .8 + i * 1.2; m.add(t, kick(1.1), rev=.04); m.add(t, bass(N(notes[i]), .5, 1, 2), rev=.05); m.add(t, fx[i](), pan=(-1) ** i * .3, rev=.3); m.add(t + .6, clap(.9), rev=.3); m.add(t + .9, tom(110 + i * 12, .7), pan=.3, rev=.2); m.add(t + 1.05, tom(90 + i * 12, .7), pan=-.3, rev=.2)
    for e in range(8): m.add(t + e * .15, hat(.4 + .4 * (e % 2), .03), pan=.3 * (-1) ** e, rev=.05); m.add(t + e * .15, bell(N(arp[i][e % 3]), .3, .5 + .05 * e), pan=-.4 + .1 * e, rev=.5)
  endcard(m, 6.8, 23); m.out(path, .4)
def fuel(path):
  m = Mix(10); m.add(.07, thud(1.1, 70), rev=.45); m.add(.47, thud(1.2, 95), rev=.45); m.add(1.45, np.concatenate([tick(1.5) for _ in range(12)]), rev=.2)
  for i in range(11):
    t = 1.5 + i * .5; m.add(t, kick(.85 + .03 * i), rev=.03)
    for e in range(4): m.add(t + e * .125, bass(N('E1') * 2 ** (i // 3 / 12 * 3), .1, .55 + .03 * i, 1 + i * .15), rev=0)
    m.add(t + .25, hat(.5 + .04 * i), pan=.3, rev=.05)
  for i, t in enumerate([1.9, 3.1, 4.3, 5.5]): m.add(t, bell(N(['E4', 'G4', 'B4', 'E5'][i]), .7, 1.3), pan=-.5 + i * .33, rev=.6); m.add(t, clap(.5), rev=.3)
  m.add(4.83, riser(.62, .5), rev=.3)
  for j, t in enumerate([5.73, 6.03, 6.33]): m.add(t, bell(N(['G5', 'A5', 'B5'][j]), .4, 1), rev=.6); m.add(t, hat(1.3, .09), rev=.3)
  endcard(m, 6.67, 25); m.out(path, .4)
def votes(path):
  m = Mix(11); m.add(.07, thud(1, 85), rev=.4); m.add(.43, thud(1.1, 110), rev=.4); m.add(1.3, whoosh(.38, 300, 6000, .9), pan=-.2, rev=.3)
  for i in range(21): m.add(1.5 + i * .25, hat(.28 + .2 * (i % 2), .025), pan=.4 * (-1) ** i, rev=.05)
  for i in range(5): m.add(1.75 + i, kick(.55), rev=.03); m.add(2.25 + i, tom(70, .4), rev=.1)
  for i, t in enumerate([1.73, 2.07, 2.4]): m.add(t, bell(N(['E4', 'G4', 'B4'][i]) / 2, .35, 1.4), pan=-.3 + i * .3, rev=.4)
  m.add(3.67, click(), rev=.2); m.add(3.67, bell(N('B4'), .3, .9), rev=.5); m.add(4.13, click(), rev=.2); m.add(4.13, bell(N('D5'), .3, .9), rev=.5)
  m.add(4.5, whoosh(.45, 400, 5000, .7), rev=.3); m.add(5.17, clap(.9), rev=.3)
  for f in ['E4', 'G4', 'B4', 'E5']: m.add(5.17, bell(N(f), .9, .8), rev=.6)
  m.add(6.05, riser(.62, .55), rev=.3); m.add(6.67, impact(.9, 1.3), rev=.5); m.add(6.93, bell(N('E5'), .6, 1), rev=.6); m.add(7.1, bell(N('B5'), .8, .8), rev=.6)
  endcard(m, 8.0, 24); m.out(path, .4)
def expand(path):
  m = Mix(11.93); m.add(.07, thud(1.1, 70), rev=.45); m.add(.4, thud(1.2, 95), rev=.45); m.add(1.15, whoosh(.42, 300, 7000, .9), pan=.2, rev=.3)
  roots = ['D2', 'F2', 'G2', 'A2']; ch = [['D4', 'F4', 'A4'], ['F4', 'A4', 'C5'], ['G4', 'B4', 'D5'], ['A4', 'C#5', 'E5']]
  fx = [lambda: bell(N('D5'), .5, 1), lambda: np.concatenate([blip(f, .05, .8) for f in (1400, 1900, 1400, 2300, 1700)]), lambda: whoosh(1.2, 150, 1800, 1.1), lambda: sweep(.9, 900, 110, .6) * env(.9, .01, 3) * .35]
  for i in range(4):
    t = 1.2 + i * 56 / 30; m.add(t, kick(1.1), rev=.04); m.add(t, bass(N(roots[i]), .7, 1, 2.2), rev=.05); m.add(t + .13, fx[i](), pan=(-1) ** i * .25, rev=.4)
    for f in ch[i]: m.add(t, bell(N(f), .8, .55), rev=.6)
    for e in range(14): m.add(t + e * 56 / 30 / 14, hat(.3 + .3 * (e % 2) + .03 * i, .03), pan=.35 * (-1) ** e, rev=.05)
    for e in range(1, 4): m.add(t + e * 56 / 30 / 4, kick(.55 + .1 * i), rev=.03); m.add(t + e * 56 / 30 / 4, bass(N(roots[i]), .2, .5 + .1 * i, 1.5), rev=0)
    if i < 3: m.add(t + 40 / 30, riser(.47, .5), rev=.3); [m.add(t + 40 / 30 + e * .04, tick(.8), pan=.5, rev=.05) for e in range(11)]
  m.add(8.3, whoosh(.4, 5000, 200, .9), rev=.4); endcard(m, 8.67, 18); m.out(path, .4)
def code(path):
  m = Mix(11.67); m.add(.07, thud(1, 85), rev=.4); m.add(.43, thud(1.1, 110), rev=.4); m.add(1.13, whoosh(.4, 300, 5000, .8), rev=.3)
  m.add(1.4, pad([N('C3'), N('G3'), N('C4'), N('E4')], 5.4, .9), rev=.5)
  for i in range(170): m.add(1.42 + i * 3.64 / 170 + rng.uniform(0, .008), tick(.5 + .3 * rng.random()), pan=rng.uniform(-.5, .1), rev=.03)
  for i in range(8): m.add(1.5 + i * .5, kick(.4), rev=.03); m.add(1.75 + i * .5, hat(.35, .03), pan=.3, rev=.05)
  for i, t in enumerate([1.62, 2.0, 2.75, 3.55]): m.add(t, bell(N(['C5', 'E5', 'G5', 'C6'][i]), .6, 1.1), pan=.45, rev=.6)
  for i in range(3): t = 1.4 + (112 + i * 14) / 30; m.add(t, blip(N(['E5', 'G5', 'C6'][i]), .12, .9), pan=.4, rev=.4); m.add(t, clap(.35), rev=.2)
  m.add(6.0, riser(.6, .55), rev=.3); m.add(6.6, whoosh(.9, 400, 8000, 1), rev=.3); m.add(6.6, impact(.8, 1.2), rev=.5)
  for i in range(4): m.add(6.6 + i * .5, kick(.9), rev=.03); m.add(6.6 + i * .5, bass(N('C2'), .3, .8, 1.6), rev=0); m.add(6.85 + i * .5, hat(.6, .04), pan=.3, rev=.05)
  for i, f in enumerate(['C4', 'E4', 'G4', 'C5']): m.add(7.43 + i * .07, bell(N(f), .7, .8), rev=.6)
  endcard(m, 8.73, 21); m.out(path, .4)
def own(path):
  m = Mix(12); m.add(.07, thud(1.1, 75), rev=.45); m.add(.4, thud(1.2, 100), rev=.45)
  roots = ['F2', 'G2', 'A#1', 'C2']; ch = [['F4', 'A4', 'C5'], ['G4', 'A#4', 'D5'], ['A#3', 'D4', 'F4'], ['C4', 'E4', 'G4']]
  fx = [lambda: np.concatenate([tick(1.3) for _ in range(10)]), lambda: whoosh(.45, 300, 6000, .9), lambda: whoosh(.4, 1500, 11000, .8, True), lambda: sweep(.4, 300, 1400, 1) * env(.4, .01, 5) * .3]
  for i in range(4):
    t = 1 + i * 2; m.add(t, fx[i](), pan=(-1) ** i * .3, rev=.3); m.add(t + .3, kick(1.1), rev=.04); m.add(t + .3, bass(N(roots[i]), .7, 1, 2), rev=.05)
    for e in range(22): m.add(t + .2 + e * .0334, tick(.55), pan=-.4 + rng.uniform(0, .2), rev=.04)
    for j, f in enumerate(ch[i]): m.add(t + .95 + j * .06, bell(N(f), .8, .7), pan=-.3 + j * .3, rev=.6)
    for e in range(1, 4): m.add(t + .3 + e * .5, kick(.6), rev=.03); m.add(t + .55 + (e - 1) * .5, hat(.5, .04), pan=.3, rev=.05); m.add(t + .3 + e * .5, bass(N(roots[i]), .2, .6, 1.5), rev=0)
    m.add(t + 1.3, clap(.8), rev=.3)
  m.add(8.55, riser(.45, .5), rev=.3); endcard(m, 9.0, 18); m.out(path, .4)
def studio(path):
  m = Mix(13); m.add(.07, thud(1.1, 80), rev=.45); m.add(1.0, whoosh(.4, 300, 6000, .9), rev=.3); m.add(1.3, pad([N('D3'), N('A3'), N('D4'), N('F#4')], 8.6, .8), rev=.5)
  cuts = [1.0, 3.0, 5.0, 6.67, 8.67]; notes = ['D2', 'B1', 'G1', 'A1', 'D2']
  for i, t in enumerate(cuts): m.add(t, kick(1), rev=.04); m.add(t, bass(N(notes[i]), .6, .9, 1.8), rev=.05); m.add(t + .3, bell(N(['F#4', 'D4', 'B4', 'E5', 'A5'][i]), .7, .9), pan=.3, rev=.6)
  for i in range(30): m.add(1.25 + i * .25, hat(.28 + .2 * (i % 2), .03), pan=.35 * (-1) ** i, rev=.05)
  m.add(3.0, whoosh(.32, 500, 7000, .8), pan=.3, rev=.3); m.add(3.75, np.concatenate([tick(1.2) for _ in range(6)]), rev=.1); m.add(5.37, click(), rev=.2); m.add(5.5, bell(N('A5'), .4, 1), rev=.6)
  m.add(6.67, whoosh(.35, 300, 4000, .8), rev=.3)
  for i in range(20): m.add(6.9 + i * .03, tick(.6), pan=-.3, rev=.04)
  m.add(7.5, bell(N('D5'), .5, 1), pan=.4, rev=.6); m.add(8.2, riser(.47, .5), rev=.3); m.add(8.67, impact(.8, 1.2), rev=.5); m.add(9.55, riser(.45, .45), rev=.3)
  endcard(m, 10.0, 21); m.out(path, .4)
def launch(path):
  m = Mix(12); m.add(.07, thud(1.1, 75), rev=.45); m.add(.37, thud(1.2, 100), rev=.45); m.add(.8, whoosh(.35, 400, 8000, .8, True), rev=.3)
  cuts = [.87, 2.87, 5.0, 6.8]; notes = ['C2', 'D#2', 'F2', 'G2']
  for i, t in enumerate(cuts):
    m.add(t, kick(1), rev=.04); m.add(t, bass(N(notes[i]), .5, .9, 2), rev=.05); m.add(t + .5, clap(.7), rev=.3)
    for e in range(8): m.add(t + e * .22, hat(.3 + .25 * (e % 2), .03), pan=.3 * (-1) ** e, rev=.05)
  for i in range(34): m.add(1.1 + i * .03, tick(.6), pan=-.3, rev=.04)
  m.add(3.5, click(), rev=.2); m.add(3.6, bell(N('G4'), .5, 1), rev=.6)
  for i in range(22): m.add(3.8 + i * .03, tick(.6), pan=-.2, rev=.04)
  m.add(5.3, bell(N('C5'), .5, .9), pan=.3, rev=.6); m.add(6.8, riser(.6, .6), rev=.3); m.add(7.4, click(), rev=.2); m.add(7.87, impact(1.1, 1.6), rev=.5)
  for f in ['C4', 'E4', 'G4', 'C5']: m.add(7.87, bell(N(f), 1, .8), rev=.6)
  endcard(m, 9.0, 23); m.out(path, .4)
def walk(path):
  m = Mix(18); m.add(.07, thud(1.1, 78), rev=.45); m.add(.37, thud(1.2, 104), rev=.45); m.add(.8, whoosh(.38, 300, 7000, .9), rev=.3)
  m.add(.8, pad([N('E3'), N('B3'), N('E4'), N('G#4')], 7.2, .75), rev=.5)
  for i in range(28): m.add(1.0 + i * .5, kick(.42 + .01 * i), rev=.03); m.add(1.25 + i * .5, hat(.3, .03), pan=.3 * (-1) ** i, rev=.05)
  m.add(2.67, whoosh(.3, 400, 5000, .7), rev=.3)
  for i in range(43): m.add(3.07 + i * 1.27 / 43, tick(.75), pan=rng.uniform(-.1, .4), rev=.04)
  m.add(4.67, click(), rev=.2); m.add(4.7, bell(N('B4'), .4, 1), pan=.4, rev=.5)
  for i in range(3): m.add(4.9 + i * .17, blip(N('E5'), .05, .35), pan=.4, rev=.3)
  for i in range(50): m.add(5.55 + i * 1.65 / 50, tick(.42), pan=.45, rev=.03)
  m.add(7.2, bell(N('E5'), .6, 1), pan=.4, rev=.6); m.add(7.27, bell(N('B5'), .7, .7), pan=.4, rev=.6)
  m.add(7.87, impact(.9, 1.2), rev=.5); roots = ['E2', 'E2', 'G2', 'A2']
  for k in range(4):
    t = 7.87 + k * .5; m.add(t, kick(1), rev=.03)
    for e in range(4): m.add(t + e * .125, bass(N(roots[k]), .1, .7, 1.6), rev=0); m.add(t + e * .125, pluck(N(['E4', 'B4', 'E5', 'G#4'][e]), .12, .6), pan=.3 * (-1) ** e, rev=.3)
  for i in range(60): m.add(7.9 + i * .03, tick(.32), pan=-.5, rev=.02)
  for i, t in enumerate([8.3, 8.75, 9.2, 9.6]): m.add(t, blip(N(['E5', 'G#5', 'B5', 'E6'][i]), .1, .8), pan=.4, rev=.4)
  m.add(9.3, riser(.57, .6), rev=.3); m.add(9.87, impact(1.1, 1.8), rev=.55)
  for f in ['E3', 'B3', 'E4', 'G#4', 'B4']: m.add(9.87, bell(N(f), 1.4, .7), rev=.6)
  m.add(9.87, pad([N('E2'), N('B2'), N('E3'), N('G#3'), N('D#4')], 4.8, 1), rev=.6)
  for k in range(6): t = 9.87 + k * .5; m.add(t, kick(.9), rev=.03); m.add(t + .25, clap(.5) if k % 2 else hat(.6, .05), rev=.2); m.add(t, bass(N('E2'), .3, .8, 1.5), rev=0)
  m.add(11.0, whoosh(.3, 800, 9000, .8, True), rev=.3); m.add(11.13, impact(.7, 1), rev=.4); m.add(12.87, whoosh(.35, 300, 6000, .8), pan=-.2, rev=.3); m.add(13.43, click(), rev=.2); m.add(13.55, bell(N('G#5'), .5, 1), rev=.6)
  m.add(14.4, riser(.47, .5), rev=.3); endcard(m, 14.87, 21); m.out(path, .45)
def cutdemo(path):
  m = Mix(11); m.add(4.9, whoosh(.5, 300, 7000, .9), rev=.3); m.add(5.05, impact(.9, 1.4), rev=.5)
  for i in range(5): t = 5.05 + i * .5; m.add(t, kick(.9), rev=.03); m.add(t, bass(N('D2'), .3, .8, 1.6), rev=0); m.add(t + .25, hat(.6, .04), pan=.3, rev=.05)
  for i, f in enumerate(['D4', 'F4', 'A4', 'D5']): m.add(5.4 + i * .3, bell(N(f), .6, .8), pan=-.3 + i * .2, rev=.6)
  m.add(7.4, riser(.47, .5), rev=.3); endcard(m, 7.87, 27); m.out(path, .4)
def v2(path):
  # the film's music is the game's own written score: the same step-sequencer pattern the kit plays, at 120 bpm so a bar is 60 frames
  m = Mix(18.7); st = .125; root = N('A1'); sc = [0, 2, 3, 5, 7, 8, 10]
  def deg(d, up): return root * 2 ** ((sc[d % 7] + 12 * (d // 7) + up) / 12)
  kickp, snarep, hatp = 'x...x...x...x.x.', '....x.......x...', 'x.x.x.x.x.x.x.xx'
  bassp = [0, None, 0, None, 0, None, 3, None, -2, None, -2, None, -3, None, -3, 4]
  leadp = [7, None, None, 9, None, 7, None, 4, None, None, 4, 5, None, 7, None, None, 9, None, None, 11, None, 9, None, 7, None, None, 4, None, 2, None, 4, None]
  padp = [0, -2, -4, -3]
  m.add(.07, glitch(.1, .5), rev=.1); m.add(.17, glitch(.1, .5), pan=.3, rev=.1); m.add(.3, thud(1.3, 70), rev=.45); m.add(.5, thud(1.3, 96), rev=.45); m.add(.75, riser(.25, .5), rev=.3)
  for i in range(int((16.0 - 1.0) / st)):
    t = 1.0 + i * st; sec = t; full = sec >= 8.0; solo = sec >= 14.0; k = i % 16
    if kickp[k] == 'x': m.add(t, kick(.95 if full else .7), rev=.03)
    if snarep[k] == 'x' and sec >= 2.0: m.add(t, clap(.55), rev=.2)
    if hatp[k] == 'x' and sec >= 2.0: m.add(t, hat(.4 if k % 4 else .6, .04), pan=.3 * (-1) ** k, rev=.05)
    b = bassp[k]
    if b is not None: m.add(t, bass(deg(b, 12), st * 1.6, .75, 1.6), rev=0)
    l = leadp[i % 32]
    if l is not None and (sec >= 5.0): m.add(t, pluck(deg(l, 36), .3, 1.5 if solo else 1.0 if full else .6), pan=.25 * (-1) ** i, rev=.45)
    if i % 8 == 0 and sec >= 2.0: c = padp[(i // 8) % 4]; m.add(t, pad([deg(c, 24), deg(c + 2, 24), deg(c + 4, 24)], st * 8.2, .9 if full else .6), rev=.5)
  say = 'A crashed probe with a blinking red light'
  for i in range(len(say)): m.add(2.2 + i * (1.53 / len(say)), tick(.6), pan=rng.uniform(-.2, .2), rev=.04)
  m.add(3.87, click(), rev=.2); m.add(4.0, impact(.9, 1.2), rev=.5)
  for j, f in enumerate(['A4', 'C5', 'E5', 'A5']): m.add(4.02 + j * .06, bell(N(f), .7, .8), pan=.3, rev=.6)
  m.add(5.0, whoosh(.3, 400, 6000, .7), rev=.3); m.add(6.5, thud(.8, 90), rev=.3)
  for j in range(6): m.add(7.0 + j * .1, blip(N('E5') * (1 + j * .06), .05, .5), pan=.3, rev=.3)
  for j in range(5): m.add(7.5 + j * .09, blip(N('A5'), .04, .45), pan=-.3, rev=.3)
  for t in (8.0, 9.0, 10.0): m.add(t - .12, whoosh(.16, 800, 9000, .8, True), rev=.3); m.add(t, impact(.8, .9), rev=.4)
  m.add(11.3, riser(.7, .8), rev=.3); m.add(12.0, impact(1.3, 1.8), rev=.55)
  for f in ['A3', 'E4', 'A4', 'C5', 'E5']: m.add(12.0, bell(N(f), 1.3, .7), rev=.6)
  m.add(13.85, whoosh(.2, 500, 7000, .6), rev=.3); m.add(15.55, riser(.45, .6), rev=.3); endcard(m, 16.0, 34); m.out(path, .45)
def cams(path):
  # drum and bass at 180 bpm: a beat is 10 frames, so every cut lands on one
  m = Mix(9.0); b = 1 / 3; m.add(.07, thud(1.2, 70), rev=.4); m.add(.43, thud(1.2, 92), rev=.4); m.add(.6, riser(.33, .6), rev=.3)
  roots = ['F1', 'F1', 'G#1', 'D#1']
  for i in range(int((6.8 - .933) / (b / 2))):
    t = .933 + i * b / 2; k = i % 16
    if k in (0, 10): m.add(t, kick(1), rev=.02)
    if k in (4, 12): m.add(t, clap(.8), rev=.18)
    m.add(t, hat(.35 if k % 2 else .55, .03), pan=.35 * (-1) ** i, rev=.04)
    if k in (7, 9, 15): m.add(t, tom(140, .25), pan=-.3, rev=.1)
    if k % 8 == 0: m.add(t, bass(N(roots[(i // 8) % 4]) * 2, b * 3.6, 1, 2.4), rev=0)
    if i % 2 == 0 and t > 1.6: m.add(t, pluck(N(['C5', 'G#4', 'F5', 'D#5', 'C5', 'G5', 'F5', 'G#5'][(i // 2) % 8]), .16, .7), pan=.4 * (-1) ** (i // 2), rev=.4)
  for t in (1.6, 2.267, 2.933): m.add(t - .1, whoosh(.14, 900, 9000, .6, True), rev=.25)
  for i in range(4): m.add(4.933 + i / 6, glitch(.12, .6), pan=.4 * (-1) ** i, rev=.1)
  m.add(5.3, riser(.3, .6), rev=.3); m.add(5.6, impact(1, 1.2), rev=.5); endcard(m, 6.8, 28); m.out(path, .4)
def lvl(path):
  # half-time at 70: space, an 808 that slides, and one drop on the finish line
  m = Mix(7.9); m.add(0, pad([N('D2'), N('A2'), N('D3'), N('F3')], 2.0, 1.1), rev=.6)
  for i in range(7): m.add(.1 + i * .24, blip(N('D5') * (1 + i * .02), .08, .35 + i * .05), pan=.5 * (-1) ** i, rev=.5)
  for i in range(16): m.add(.2 + i * .1 * (1 - i * .018), hat(.25 + i * .02, .03), pan=.3, rev=.1)
  m.add(.9, riser(.9, .9), rev=.35); m.add(1.8, impact(1.4, 2.2), rev=.6)
  for f in ['D3', 'A3', 'D4', 'F4', 'A4']: m.add(1.8, bell(N(f), 1.6, .7), rev=.65)
  for j, (t, f, d) in enumerate([(1.8, 'D1', .8), (2.66, 'D1', .4), (3.09, 'F1', .4), (3.51, 'C1', .8), (4.37, 'D1', .4), (4.8, 'A1', .6)]):
    x = bass(N(f) * 2, d, 1.1, 2.6) * (1 + .0 * j); m.add(t, x, rev=0); m.add(t, kick(1), rev=.02)
  for t in (2.23, 3.94, 5.2): m.add(t, clap(.9), rev=.3)
  for i in range(int((5.66 - 1.8) / .107)): m.add(1.8 + i * .107, hat(.22 if i % 3 else .45, .025), pan=.4 * (-1) ** i, rev=.05)
  for i, f in enumerate(['F5', 'D5', 'A4', 'D5', 'F5', 'A5', 'G5', 'F5']): m.add(2.66 + i * .43, pluck(N(f), .5, .8), pan=.3 * (-1) ** i, rev=.6)
  endcard(m, 5.667, 25); m.out(path, .4)
def prop(path):
  # house at 124: four on the floor under the typing, stabs when the prop lands
  m = Mix(8.8); b = 60 / 124; say = 41
  for i in range(say): m.add(.2 + i * (2.0 / say), tick(.7), pan=rng.uniform(-.5, -.1), rev=.04)
  for i in range(int(6.4 / b)):
    t = .03 + i * b; m.add(t, kick(.8 if t < 2.8 else 1), rev=.02)
    if t >= .9: m.add(t + b / 2, hat(.55, .06), rev=.1)
    if i % 2 and t >= 1.9: m.add(t, clap(.6), rev=.25)
    if t >= 2.8:
      r = ['A1', 'A1', 'F1', 'G1'][(i // 2) % 4]
      for e in (0, .75): m.add(t + e * b / 1, bass(N(r) * 2, b * .45, .8, 1.8), rev=0) if e == 0 else m.add(t + b * .75, bass(N(r) * 4, b * .2, .6, 1.8), rev=0)
      if i % 2 == 0: ch = [['A3', 'C4', 'E4', 'G4'], ['F3', 'A3', 'C4', 'E4']][(i // 4) % 2]; [m.add(t + b * .5, pluck(N(f) * 2, .3, .9), pan=.3, rev=.55) for f in ch]; [m.add(t + b * 1.25, pluck(N(f) * 2, .22, .7), pan=-.3, rev=.55) for f in ch]
  m.add(2.47, click(), rev=.2); m.add(2.55, riser(.25, .5), rev=.3); m.add(2.8, impact(1, 1.3), rev=.5)
  for j, f in enumerate(['A4', 'C5', 'E5', 'G5']): m.add(2.82 + j * .05, bell(N(f), .8, .8), pan=.3, rev=.6)
  m.add(3.2, whoosh(.5, 300, 5000, .7), rev=.3)
  for j in range(5): m.add(4.45 + j * .32, blip(N('E5') * 2 ** (j / 12), .07, .6), pan=.4 * (-1) ** j, rev=.4)
  m.add(6.3, riser(.37, .6), rev=.3); endcard(m, 6.667, 22); m.out(path, .4)
def doge(path):
  # a slow build: a drone under the dedication, a heartbeat, then drums at 120 so every one-second cut lands on a beat
  m = Mix(35.0); m.add(0, pad([N('D2'), N('A2')], 3.2, 1.1), rev=.7)
  for i in range(46): m.add(.2 + i * (1.33 / 46), tick(.5), pan=rng.uniform(-.2, .2), rev=.05)
  m.add(2.5, impact(.9, 2.4), rev=.6); m.add(2.5, pad([N('D2'), N('A2'), N('D3'), N('F3'), N('A3')], 5.6, 1), rev=.65)
  for i in range(5): m.add(2.5 + i, thud(.7, 60), rev=.4); m.add(2.72 + i, thud(.4, 60), rev=.4)
  m.add(3.37, bell(N('A4'), 1.4, .6), rev=.7); m.add(5.5, impact(1.2, 2), rev=.6)
  for f in ['D4', 'F4', 'A4']: m.add(5.5, bell(N(f), 1.6, .6), rev=.7)
  m.add(7.3, riser(.7, .7), rev=.3); m.add(8.07, thud(1.4, 64), rev=.45); m.add(8.4, thud(1.4, 86), rev=.45); m.add(9.3, riser(.7, .9), rev=.3)
  prog = [['D2', 'D2', 'A#1', 'C2'], ['F2', 'F2', 'C2', 'G2'], ['D2', 'A#1', 'F2', 'C2']]; arp = [['D4', 'F4', 'A4', 'D5'], ['F4', 'A4', 'C5', 'F5'], ['D4', 'A4', 'D5', 'F5']]
  for b in range(32):
    t = 10.0 + b * .5; sec = 0 if t < 15 else 1 if t < 20 else 2; r = prog[sec][(b // 4) % 4]
    if b % 10 == 0 or t in (15.0, 20.0): m.add(t, impact(1 if b else 1.3, 1.2), rev=.5)
    if sec < 2 or b % 2 == 0: m.add(t, kick(1), rev=.03)
    if b % 2: m.add(t, clap(.8 if sec < 2 else 1), rev=.3)
    for e in range(4):
      m.add(t + e * .125, hat(.32 if e % 2 else .5, .03), pan=.3 * (-1) ** e, rev=.05)
      if sec < 2 or e % 2 == 0: m.add(t + e * .125, bass(N(r) * 2, .11, .75, 1.8), rev=0)
      m.add(t + e * .125, pluck(N(arp[sec][(e + b) % 4]), .2, .75 if sec else .55), pan=.35 * (-1) ** (e + b), rev=.45)
    if b % 8 == 0: m.add(t, pad([N(r) * 2, N(r) * 3, N(r) * 4], 4.1, 1), rev=.6)
    if b % 2 == 0 and t not in (10.0,): m.add(t - .1, whoosh(.14, 800, 9000, .45, True), rev=.25)
  m.add(25.2, riser(1.5, 1.1), rev=.35); m.add(26.0, pad([N('D2'), N('A2'), N('D3')], 1.2, .9), rev=.6)
  m.add(26.77, impact(1.5, 2.6), rev=.65)
  for j, f in enumerate(['D4', 'A4', 'D5', 'F5', 'A5']): m.add(26.8 + j * .07, bell(N(f), 1.8, .8), pan=.3 * (-1) ** j, rev=.7)
  m.add(28.2, riser(.8, 1), rev=.35); m.add(29.0, impact(1.6, 3), rev=.7); m.add(29.0, pad([N('D2'), N('A2'), N('D3'), N('F#3'), N('A3'), N('D4')], 5.6, 1.3), rev=.7)
  for k in range(6): t = 29.0 + k * .5; m.add(t, kick(.9), rev=.03); m.add(t, bass(N('D2') * 2, .3, .8, 1.6), rev=0); m.add(t + .25, hat(.5, .05), rev=.1)
  for j, f in enumerate(['D5', 'F#5', 'A5', 'D6']): m.add(29.8 + j * .18, bell(N(f), 1.2, .7), pan=.3 * (-1) ** j, rev=.7)
  m.add(32.0, impact(1, 2), rev=.6); m.add(32.5, bell(N('D5'), 1.5, .9), rev=.7); m.add(32.5, bell(N('A5'), 1.6, .6), rev=.7); m.out(path, 1.2)
def dogefast(path):
  # 150 bpm, a beat every 12 frames: full beats for the long cuts, double time for the short ones, a roll for the strobe
  m = Mix(12.8); b = .4; m.add(0, impact(1.2, 1.2), rev=.5)
  for i in range(8):
    t = i * b; m.add(t, kick(1), rev=.02); m.add(t, bass(N(['D1', 'D1', 'F1', 'C1'][i // 2]) * 2, b * .9, 1, 2.4), rev=0)
    if i % 2: m.add(t, clap(.9), rev=.25)
    for e in range(4): m.add(t + e * .1, hat(.3 if e % 2 else .5, .03), pan=.3 * (-1) ** e, rev=.05)
    m.add(t - .06, whoosh(.1, 900, 9000, .5, True), rev=.2) if i else None
  for i in range(16):
    t = 3.2 + i * .2; m.add(t, kick(.95), rev=.02); m.add(t + .1, hat(.5, .03), pan=.3 * (-1) ** i, rev=.05)
    if i % 2: m.add(t, clap(.8), rev=.2)
    m.add(t, bass(N(['D1', 'F1', 'G1', 'A1'][i // 4]) * 2, .18, 1, 2.6), rev=0); m.add(t, pluck(N(['D5', 'F5', 'A5', 'D6', 'C6', 'A5', 'F5', 'A5'][i % 8]), .14, .9), pan=.4 * (-1) ** i, rev=.4)
  for i in range(12): m.add(6.4 + i * .1, clap(.5 + i * .04), pan=.3 * (-1) ** i, rev=.15); m.add(6.4 + i * .1, tom(120 + i * 14, .5), rev=.1)
  m.add(6.4, riser(1.2, 1.1), rev=.3); m.add(7.6, impact(1.6, 2.6), rev=.65)
  for f in ['D3', 'A3', 'D4', 'F#4', 'A4']: m.add(8.4, bell(N(f), 1.8, .8), rev=.7)
  m.add(8.4, impact(1.3, 2.2), rev=.6); m.add(8.4, pad([N('D2'), N('A2'), N('D3'), N('F#3'), N('A3')], 3.6, 1.2), rev=.7)
  for k in range(6): m.add(8.4 + k * .4, kick(.8), rev=.03); m.add(8.6 + k * .4, hat(.5, .05), rev=.1)
  m.add(11.0, impact(.9, 1.6), rev=.6); m.add(11.3, bell(N('D5'), 1.2, .9), rev=.7); m.out(path, .8)
def model(path):
  # 150 bpm again so the 12-frame cuts land on beats, but sparse: a pulse, then one switch
  m = Mix(9.1); m.add(.07, thud(1.3, 66), rev=.45)
  for i in range(8):
    t = 1.0 + i * .4; m.add(t, kick(.9), rev=.02); m.add(t, bass(N(['E1', 'E1', 'G1', 'A1'][i // 2]) * 2, .34, .9, 2), rev=0); m.add(t + .2, hat(.5, .04), rev=.08); m.add(t, pluck(N(['E4', 'B4', 'E5', 'G5', 'B4', 'E5', 'G5', 'B5'][i]), .25, .8), pan=.3 * (-1) ** i, rev=.45)
    if i % 2: m.add(t, clap(.7), rev=.25)
  m.add(4.2, pad([N('E2'), N('B2'), N('E3')], 2.6, 1), rev=.6)
  for i in range(10): m.add(4.4 + i * .11, tick(.6), pan=rng.uniform(-.3, .3), rev=.05)
  m.add(4.9, riser(.43, .7), rev=.3); m.add(5.33, impact(1.4, 2), rev=.6); m.add(5.33, click(), rev=.2)
  for j, f in enumerate(['E4', 'G#4', 'B4', 'E5']): m.add(5.36 + j * .06, bell(N(f), 1.2, .8), pan=.3 * (-1) ** j, rev=.65)
  endcard(m, 6.667, 37); m.out(path, .4)
def sfirst(path):
  # the first launch film's palette, moved to E minor and cut to this film's own edit points (frames / 30)
  B = .5; m = Mix(21.15); f = lambda n: n / 30
  m.add(.07, thud(1, 70), rev=.4); m.add(.57, thud(1, 95), rev=.4); m.add(f(49), whoosh(.45, 300, 7000), rev=.3)
  m.add(2, pad([N('E2'), N('B2'), N('E3')], 3, .8), rev=.5); m.add(f(86), riser(.95, .5), rev=.3); m.add(f(116), click(), rev=.2); m.add(f(118), whoosh(.42, 500, 9000, .9, True), rev=.3); m.add(5, impact(.8), rev=.4)
  for k in range(4):  # Grok builds it
    t = 5 + k * B; m.add(t, kick(.9), rev=.03)
    for e in range(2): m.add(t + e * .25, bass(N('E1') * 2, .22, .8), rev=0); m.add(t + .125 + e * .25, hat(.7), pan=.3, rev=.05)
  for i in range(90): m.add(5 + i * .021, tick(.35), pan=-.5, rev=.02)
  for i in range(6): m.add(5.6 + i * .2, blip(N(['E4', 'G4', 'A4', 'B4', 'D5', 'E5'][i]), .12), pan=.4, rev=.4)
  m.add(6.5, riser(.5, .6), rev=.3); m.add(7, impact(1), rev=.5)
  roots = ['E1', 'G1', 'A1', 'C2', 'B1']; chords = [['E4', 'G4', 'B4'], ['G3', 'B3', 'D4'], ['A3', 'C4', 'E4'], ['C4', 'E4', 'G4'], ['B3', 'D4', 'F#4']]
  for k in range(9):  # talking to the agent: the full beat
    t = 7 + k * B; w = min(4, k // 2); m.add(t, kick(1), rev=.03)
    if k % 2: m.add(t, clap(.9), rev=.25)
    for e in range(4): m.add(t + e * .125, hat(.5 + .4 * (e % 2), .04 + .05 * (e == 2)), pan=.35 if e % 2 else -.2, rev=.05); m.add(t + e * .125, pluck(N(chords[w][(e + k) % 3]) * (2 if e == 3 else 1), .2, .9), pan=-.4 + .27 * e, rev=.35)
    for e in range(2): m.add(t + e * .25, bass(N(roots[w]) * 2, .23, .9, 1.4), rev=0)
  m.add(f(238), click(), rev=.2); m.add(f(238), blip(N('B5'), .25, .7), rev=.6)
  for i in range(30): m.add(f(246) + i * .03, tick(.8), pan=rng.uniform(-.3, .3), rev=.08)   # the sentence being heard
  m.add(f(296), whoosh(.3, 2000, 12000, .7, True), rev=.4); m.add(f(300), impact(.9, 1.2), rev=.5)
  for i, fr in enumerate(['E5', 'G5', 'B5']): m.add(f(302) + i * .09, bell(N(fr), .6, .8), pan=.3 * (-1) ** i, rev=.6)  # things land
  for i, hz in enumerate([60, 52, 44]): m.add(11.5 + i * B, impact(.9 + .15 * i, 1.2 + .5 * i), rev=.5); m.add(11.5 + i * B, thud(.9, hz + 30), rev=.3)
  m.add(f(394), whoosh(.38, 300, 9000, .7, True), rev=.3)
  for k in range(5):  # the launch panel
    t = 13.5 + k * B; m.add(t, kick(.8), rev=.03)
    for e in range(4): m.add(t + e * .125, bass(N('E1') * 2, .11, .7), rev=0); m.add(t + e * .125, pluck(N(['E4', 'B4', 'E5', 'G5'][e]), .16, .6 + .08 * k), pan=.3 * (-1) ** e, rev=.3)
  m.add(f(427), riser(1, .5), rev=.3); m.add(f(457), click(), rev=.2); m.add(f(457), impact(1.1, 1.4), rev=.5); m.add(16, whoosh(.5, 200, 7000, .9, True), rev=.4)
  m.add(16.5, impact(1.1, 2), rev=.6); m.add(16.5, pad([N('E3'), N('G3'), N('B3'), N('F#4')], 1.2, 1.2), rev=.6)
  m.add(f(518), thud(1, 60), rev=.5); m.add(f(518), pad([N('E2'), N('B2'), N('E3'), N('G3'), N('F#4')], 3.6, 1.1), rev=.6)
  for i in range(34): m.add(f(518) + .6 + i * 1.1 / 30, tick(.9), pan=rng.uniform(-.2, .2), rev=.1)
  m.add(f(518) + 2.1, blip(N('E5'), .25, .8), rev=.6); m.add(f(518) + 2.1, blip(N('B5'), .3, .5), rev=.6)
  m.out(path, .45)
def sfirst2(path):
  # 150 bpm, dry and digital: sub, clicks and bleeps, a cut on every 12 frames. No pads until the end card.
  m = Mix(18.7); f = lambda n: n / 30; g = .4
  for i in range(24): m.add(i * .024, tick(.7), pan=rng.uniform(-.2, .2), rev=.03)   # the command being typed
  m.add(f(18), impact(1.1, 1.2), rev=.4); m.add(f(18), glitch(.18, .5), rev=.1)
  def bars(t0, n, root, lead=None, busy=1):
    for k in range(n):
      t = t0 + k * g; m.add(t, kick(1), rev=.02); m.add(t, bass(N(root) * 2, .3, 1, 2.2), rev=0); m.add(t + .2, hat(.8, .03), pan=.3, rev=.04)
      if busy: m.add(t + .1, hat(.4, .02), pan=-.3, rev=.03); m.add(t + .3, hat(.4, .02), pan=-.3, rev=.03)
      if k % 2: m.add(t, clap(.8), rev=.2)
      if lead: m.add(t, blip(N(lead[k % len(lead)]), .08, .7), pan=.4 * (-1) ** k, rev=.35); m.add(t + .2, blip(N(lead[(k + 2) % len(lead)]) * 2, .05, .4), pan=-.4 * (-1) ** k, rev=.35)
  bars(f(36), 7, 'D1', ['D5', 'A4', 'F5', 'C5']); m.add(f(72), click(), rev=.2)
  for i in range(4): m.add(f(86) + i * 8 / 30, blip(1320 + 220 * i, .06, .8), rev=.3)          # readout lines
  m.add(f(118), glitch(.1, .6), rev=.1); bars(f(120), 5, 'F1', ['F5', 'C5', 'A5', 'G5'])
  for i in range(70): m.add(f(120) + i * .027, tick(.3), pan=-.5, rev=.02)
  m.add(f(176), whoosh(.14, 2000, 9000, .7, True), rev=.2)
  for i in range(3):                                                                             # the voice: no drums, three phrases
    t = f(180 + i * 16); m.add(t, thud(.9, 70 - 8 * i), rev=.3)
    for j in range(9): m.add(t + j * .05, .5 * bp(rng.standard_normal(int(.045 * SR)), 300 + 500 * rng.random(), 2400) * env(.045, .004, 5), pan=rng.uniform(-.15, .15), rev=.15)
  bars(f(228), 2, 'D1', None, 0); m.add(f(228), bell(N('A5'), .4, 1), rev=.5)
  bars(f(252), 4, 'D1', ['D5', 'F5', 'A5', 'C6'])
  for i in range(4): m.add(f(256) + i * 7 / 30, bell(N(['D5', 'F5', 'A5', 'D6'][i]), .5, .9), pan=.4, rev=.5)   # things landing
  for i in range(3): m.add(f(300 + i * 10), impact(.9, .5), rev=.3); m.add(f(300 + i * 10), glitch(.12, .5), pan=.3 * (i - 1), rev=.1)
  bars(f(330), 7, 'A1', ['A4', 'E5', 'C5', 'G5']); m.add(f(372), click(), rev=.2); m.add(f(372), impact(1, 1), rev=.4)
  for i in range(4): m.add(f(386) + i * 7 / 30, blip(1320 + 220 * i, .06, .8), rev=.3)
  m.add(f(408), riser(.4, .6), rev=.3)
  for i in range(6): m.add(f(420 + i * 4), kick(1), rev=.02); m.add(f(420 + i * 4), glitch(.1, .5), rev=.08)
  endcard(m, f(444), 38); m.out(path, .4)
def newui(path):
  # 150 bpm, hard and dry: a cut on every hit, ticks for typing, real drums only where the game plays.
  m = Mix(17.6); f = lambda n: n / 30
  for i in range(10): m.add(i * .03, tick(.6), pan=rng.uniform(-.3, .3), rev=.03)
  m.add(f(6), riser(.2, .5), rev=.2); m.add(f(12), impact(1.2, 1.2), rev=.45); m.add(f(12), glitch(.16, .6), rev=.1)
  def beat(t, root, lead=None, k=0, busy=1):
    m.add(t, kick(1), rev=.02); m.add(t, bass(N(root) * 2, .28, 1, 2.3), rev=0); m.add(t + .2, hat(.8, .03), pan=.3, rev=.04)
    if busy: m.add(t + .1, hat(.4, .02), pan=-.3, rev=.03); m.add(t + .3, hat(.4, .02), pan=-.3, rev=.03)
    if k % 2: m.add(t, clap(.8), rev=.2)
    if lead: m.add(t, blip(N(lead[k % len(lead)]), .08, .7), pan=.4 * (-1) ** k, rev=.35); m.add(t + .2, blip(N(lead[(k + 2) % len(lead)]) * 2, .05, .4), pan=-.4 * (-1) ** k, rev=.35)
  for k in range(4): t = f(30 + k * 15); beat(t, 'D1', ['D5', 'A4', 'F5', 'C5'], k); m.add(t, thud(.7, 90), rev=.2)          # home: four hits
  m.add(f(90), whoosh(.16, 1500, 9000, .7, True), rev=.2); m.add(f(90), impact(.9, .6), rev=.3); m.add(f(102), click(), rev=.2)
  for k in range(5):                                                                                                   # the game plays: full drums, a rising line
    t = f(110 + k * 15); beat(t, 'F1', ['F5', 'A5', 'C6', 'D6', 'F6'], k); m.add(t + .25, kick(.8), rev=.02); m.add(t, bell(N(['F5', 'A5', 'C6', 'D6', 'F6'][k]), .4, .8), pan=.3, rev=.5)
  m.add(f(184), whoosh(.5, 400, 8000, .9), rev=.25)
  for k in range(4): beat(f(186 + k * 12), 'A1', ['A4', 'E5', 'C5', 'G5'], k)
  m.add(f(234), thud(.9, 70), rev=.3)
  for i in range(30): m.add(f(236) + i * .043, tick(.5), pan=rng.uniform(-.25, .25), rev=.03)                          # typing the brief
  for k in range(3): m.add(f(246 + k * 12), bass(N('D1') * 2, .28, .8, 2), rev=0); m.add(f(246 + k * 12) + .2, hat(.6, .03), pan=.3, rev=.04)
  m.add(f(276), whoosh(.3, 800, 9000, .8, True), rev=.2); m.add(f(290), click(), rev=.2); m.add(f(290), impact(1, .8), rev=.35)
  for k in range(3):
    t = f(306 + k * 24); m.add(t, impact(.8, .5), rev=.3); beat(t, 'D1', ['D5', 'F5', 'A5'], k); beat(t + .4, 'D1', ['A5', 'C6', 'D6'], k + 1, 0)
  for j in range(9): m.add(f(332) + j * .05, .5 * bp(rng.standard_normal(int(.045 * SR)), 300 + 500 * rng.random(), 2400) * env(.045, .004, 5), pan=rng.uniform(-.15, .15), rev=.15)   # the voice
  m.add(f(378), whoosh(.25, 300, 6000, .8), rev=.3); m.add(f(384), thud(1, 60), rev=.3)
  for k in range(3): beat(f(390 + k * 12), 'F1', ['F5', 'C5', 'A5'], k, 0)
  m.add(f(414), riser(.4, .7), rev=.3)
  for i in range(12): m.add(f(426 + i * 3), kick(.9) if i % 2 == 0 else hat(1, .03), rev=.02); m.add(f(426 + i * 3), glitch(.08, .45), pan=.4 * (-1) ** i, rev=.06)
  t = f(462); m.add(t, impact(1.3, 1.8), rev=.5); m.add(t, pad([N('D3'), N('A3'), N('F4'), N('D5')], 2.2, 1), rev=.6)
  for i, n in enumerate(['D5', 'A5', 'D6']): m.add(t + .15 + i * .14, bell(N(n), .7, .9), pan=(i - 1) * .4, rev=.6)
  m.out(path, .5)
def newui2(path):
  # 120 bpm like the launch film: quiet while the pages assemble, the full groove only while the game plays.
  B = .5; m = Mix(24.5); b = lambda k: k * B
  m.add(b(0) + .07, thud(1, 70), rev=.4); m.add(b(1) + .07, thud(1, 95), rev=.4); m.add(b(3.25), whoosh(.45, 300, 7000), rev=.3)
  m.add(b(4), pad([N('A2'), N('E3'), N('A3')], 2.6, .8), rev=.5)
  for i in range(26): m.add(b(4) + (i * 1.4 + 1) / 30, tick(.8), pan=-.6 + 1.2 * (i % 5) / 4, rev=.08)          # pieces landing
  for i in range(5): m.add(b(4) + (16 + i * 3) / 30, blip(N(['A4', 'C5', 'D5', 'E5', 'G5'][i]), .1, .7), pan=-.4 + .2 * i, rev=.4)
  for k in range(6, 9):
    m.add(b(k), kick(.8), rev=.03)
    for e in range(2): m.add(b(k + e * .5), bass(N('A1'), .22, .7), rev=0); m.add(b(k + .25 + e * .5), hat(.6), pan=.3, rev=.05)
  m.add(b(9.2), click(), rev=.2); m.add(b(9.45), whoosh(.3, 500, 9000, .9, True), rev=.3); m.add(b(10), impact(.8), rev=.4)
  for i in range(8): m.add(b(10) + (3 + i * 3) / 30, tick(.8), pan=.5 - i / 8, rev=.08)
  m.add(b(10) + 14 / 30, blip(N('E5'), .16, .8), rev=.5)
  for k in range(11, 13): m.add(b(k), kick(.8), rev=.03); m.add(b(k), bass(N('A1'), .22, .7), rev=0); m.add(b(k + .5), hat(.7), pan=.3, rev=.05)
  m.add(b(13.2), click(), rev=.2); m.add(b(13), riser(.5, .6), rev=.3); m.add(b(14), impact(1), rev=.5)
  roots = ['A1', 'C2', 'D2', 'F1']; chords = [['A3', 'C4', 'E4'], ['C4', 'E4', 'G4'], ['D4', 'F4', 'A4'], ['F3', 'A3', 'C4']]
  for k in range(14, 22):
    w = (k - 14) // 2; m.add(b(k), kick(1), rev=.03)
    if k % 2: m.add(b(k), clap(.9), rev=.25)
    for e in range(4): m.add(b(k + e * .25), hat(.5 + .4 * (e % 2), .04 + .05 * (e == 2)), pan=.35 if e % 2 else -.2, rev=.05); m.add(b(k + e * .25), pluck(N(chords[w][(e + k) % 3]) * (2 if e == 3 else 1), .2, .9), pan=-.4 + .27 * e, rev=.35)
    for e in range(2): m.add(b(k + e * .5), bass(N(roots[w]), .23, .9, 1.4), rev=0)
  m.add(b(15.8), whoosh(.42, 400, 8000, .8), pan=-.3, rev=.3); m.add(b(17.85), whoosh(.3, 2000, 12000, .7, True), rev=.4); m.add(b(18), blip(1760, .3, .5), rev=.6); m.add(b(19.85), whoosh(.5, 200, 5000, .9), pan=.3, rev=.3)
  for i, f in enumerate([60, 52, 44]): m.add(b(22 + i), impact(.9 + .15 * i, 1.2 + .5 * i), rev=.5); m.add(b(22 + i), thud(.9, f + 30), rev=.3)
  m.add(b(25.35), whoosh(.38, 300, 9000, .7, True), rev=.3); m.add(b(26), thud(.9, 80), rev=.3)
  for i in range(34): m.add(b(26) + (8 + i) / 30, tick(.8), pan=rng.uniform(-.25, .25), rev=.06)                      # typing the brief
  for k in range(27, 30):
    m.add(b(k), kick(.7), rev=.03)
    for e in range(2): m.add(b(k + e * .5), bass(N('D2'), .22, .7), rev=0); m.add(b(k + .25 + e * .5), hat(.6), pan=.3, rev=.05)
  m.add(b(30.13), click(), rev=.2); m.add(b(30.3), whoosh(.35, 500, 9000, .9, True), rev=.3); m.add(b(31), impact(.9), rev=.4)
  for i in range(9): m.add(b(31) + (3 + i * 3) / 30, tick(.8), pan=-.5 + i / 8, rev=.08)
  for k in range(32, 35):
    m.add(b(k), kick(.8), rev=.03)
    for e in range(4): m.add(b(k + e * .25), bass(N('F1') * 2, .11, .6), rev=0); m.add(b(k + e * .25), pluck(N(['F3', 'C4', 'F4', 'A4'][e]), .16, .6), pan=.3 * (-1) ** e, rev=.3)
  for i in range(22): m.add(b(31) + (22 + i) / 30, tick(.6), pan=.4, rev=.05)
  m.add(b(34.73), click(), rev=.2); m.add(b(35.5), thud(1, 70), rev=.3)
  for i in range(10): m.add(b(35.5) + (4 + i * 2.2) / 30, blip(N(['A4', 'C5', 'D5', 'E5', 'G5', 'A5', 'C6', 'D6', 'E6', 'G6'][i]), .12, .8), pan=-.5 + i / 9, rev=.45)
  for k in (36.5, 37.5): m.add(b(k), kick(.8), rev=.03); m.add(b(k), bass(N('A1'), .22, .7), rev=0)
  m.add(b(38.3), whoosh(.3, 300, 6000, .8), rev=.3); m.add(b(38.5) + .07, thud(1, 70), rev=.4); m.add(b(38.5) + .3, thud(1, 95), rev=.4)
  m.add(b(40.5), whoosh(.5, 200, 7000, .9, True), rev=.4); m.add(b(41.5), impact(1.1, 2), rev=.6); m.add(b(41.5), pad([N('A3'), N('C4'), N('E4'), N('B4')], 1.4, 1.2), rev=.6)
  m.add(b(43), thud(1, 60), rev=.5); m.add(b(43), pad([N('A2'), N('E3'), N('A3'), N('C4'), N('B4')], 3.4, 1.1), rev=.6)
  for i in range(22): m.add(b(43) + .6 + i * 1.1 / 30, tick(.9), pan=rng.uniform(-.2, .2), rev=.1)
  m.add(b(43) + 1.7, blip(N('A5'), .25, .8), rev=.6); m.add(b(43) + 1.7, blip(N('E6'), .3, .5), rev=.6)
  m.out(path, .45)
def tour(path):
  # 150 bpm, 32 s. Times are the cuts in film/tour.html.
  B = .4; m = Mix(32.2)
  def beat(t0, n, root, ch=None, hard=1):
    for k in range(n):
      t = t0 + k * B; m.add(t, kick(1), rev=.03); m.add(t + B / 2, hat(.8, .06), pan=.25, rev=.06); m.add(t, bass(N(root), .18, .95, 1.5), rev=0); m.add(t + B / 2, bass(N(root), .16, .8, 1.5), rev=0)
      if k % 2: m.add(t, clap(.85 * hard), rev=.22)
      if ch:
        for e in range(4): m.add(t + e * B / 4, pluck(N(ch[(e + k) % len(ch)]) * (2 if e % 2 else 1), .15, .75), pan=-.45 + .3 * e, rev=.38)
  for i in range(8):
    t = i * .6; m.add(t, impact(.75 + .05 * i, .7), rev=.35); m.add(t, thud(.9, 66 - 3 * i), rev=.2); m.add(t + .3, hat(.8, .05), pan=(-1) ** i * .4, rev=.1); m.add(t, bass(N(['D2', 'D2', 'F2', 'F2', 'C2', 'C2', 'D2', 'D2'][i]), .3, .9, 1.4), rev=0)
    for e in range(3): m.add(t + e * .05, tick(1), pan=-.5 + .5 * e, rev=.1)
    m.add(t + .12, blip(N(['D5', 'F5', 'A5', 'C6', 'A5', 'F5', 'D6', 'A5'][i]), .07, .45), pan=.5, rev=.4)
  m.add(4.62, whoosh(.3, 300, 10000, .9), rev=.3); m.add(4.8, impact(1.2, 1.2), rev=.5)
  for i in range(8): m.add(4.8 + i * .045, tick(1), pan=-.7 + .2 * i, rev=.1); m.add(4.8 + i * .045, thud(.35, 120 + 20 * i), pan=-.7 + .2 * i, rev=.1)
  m.add(5.22, blip(N('A5'), .15, .7), rev=.5); beat(5.2, 3, 'D2', ['D4', 'F4', 'A4'])
  m.add(6.4, impact(1, 1.4), rev=.5); m.add(6.4, pad([N('D3'), N('A3'), N('F4')], .9, .9), rev=.6); m.add(6.62, whoosh(.66, 180, 11000, 1.1), rev=.35)
  rr = ['D2', 'D2', 'Bb1', 'C2', 'F2', 'C2', 'D2']; cc = [['D4', 'F4', 'A4'], ['D4', 'A4', 'F4'], ['Bb3', 'D4', 'F4'], ['C4', 'E4', 'G4'], ['F4', 'A4', 'C5'], ['C4', 'G4', 'E4'], ['D4', 'A4', 'D5']]
  for i in range(7):
    t = 7.3 + i * 1.4; m.add(t, impact(.7, .7), rev=.35)
    if i: m.add(t - .24, whoosh(.42, 300 + 120 * i, 11000, 1, i % 2 == 0), pan=(-1) ** i * .45, rev=.3)
    m.add(t + .34, blip(N('D6'), .09, .6), pan=.4, rev=.4); m.add(t + .34, tick(1), pan=.4, rev=.1)
    for k in range(7):
      q = t + k * .2; m.add(q, hat(.6 + .3 * (k % 2), .04), pan=.3 * (-1) ** k, rev=.05)
      if k % 2 == 0: m.add(q, kick(1), rev=.03); m.add(q, bass(N(rr[i]), .18, .9, 1.4), rev=0)
      if k in (2, 6): m.add(q, clap(.8), rev=.2)
      for e in range(2): m.add(q + e * .1, pluck(N(cc[i][(k + e) % 3]) * (2 if e else 1), .14, .7), pan=-.4 + .8 * e, rev=.38)
  for i in range(30): m.add(8.85 + i * .034, tick(.45), pan=rng.uniform(-.3, .3), rev=.05)
  for i in range(44): m.add(14.4 + i * .028, tick(.5), pan=rng.uniform(-.5, .1), rev=.05)
  for h in (.25, .55, .8, 1.05): m.add(15.7 + h, thud(.8, 90), rev=.15); m.add(15.7 + h, hat(1, .05), rev=.1)
  m.add(17.1, whoosh(.5, 9000, 200, .9), rev=.4); m.add(17.45, impact(1.3, 2), rev=.6); m.add(17.45, thud(1, 44), rev=.4); m.add(18.02, whoosh(.3, 200, 12000, 1.1, True), rev=.3)
  for i, (t, r) in enumerate([(18.3, 'D2'), (19.1, 'F2'), (19.7, 'C2'), (20.3, 'Bb1'), (20.9, 'C2')]):
    d = .8 if i == 0 else .6; m.add(t, impact(1.1, .9), rev=.4); m.add(t, kick(1.1), rev=.03); m.add(t + d / 2, clap(.95), rev=.25); m.add(t + d * .75, kick(.8), rev=.03); m.add(t, bass(N(r), d * .8, 1, 1.6), rev=0)
    for e in range(int(d / .1)): m.add(t + e * .1, hat(.5 + .3 * (e % 2), .03), pan=.4 * (-1) ** e, rev=.05); m.add(t + e * .1, pluck(N(cc[i][e % 3]) * 2, .12, .8), pan=-.3 + .2 * (e % 4), rev=.35)
  for t in (19.2, 19.8): m.add(t, whoosh(.14, 800, 12000, 1), rev=.15); m.add(t + .1, thud(1.1, 75), rev=.25); m.add(t + .1, hat(1.2, .09), rev=.2)
  for i in range(4): t = 21.5 + i * .6; m.add(t, impact(.9, .7), rev=.35); m.add(t, thud(1, 70), rev=.2)
  beat(21.5, 6, 'D2', ['D5', 'A4', 'F4'], 1)
  for h in (.2, .5, .8, 1.15, 1.45, 1.8, 2.1): m.add(21.5 + h, thud(.9, 95), rev=.2); m.add(21.5 + h, hat(1.1, .06), pan=rng.uniform(-.4, .4), rev=.15)
  m.add(23.75, whoosh(.34, 250, 10000, 1), rev=.3); m.add(23.9, impact(1.1, 1.6), rev=.5); m.add(23.9, pad([N('D3'), N('A3'), N('F4'), N('C5')], 2.8, .95), rev=.6)
  for k in range(7): t = 23.9 + k * B; m.add(t, kick(.9), rev=.03); m.add(t + B / 2, hat(.7, .05), pan=.3, rev=.05); m.add(t, bass(N('Bb1' if k < 3 else 'C2'), .28, .85, 1.2), rev=0); [m.add(t + e * .1, pluck(N(['D5', 'F5', 'A5', 'C6', 'A5', 'F5'][(k * 4 + e) % 6]), .15, .6), pan=-.5 + .33 * e, rev=.45) for e in range(4)]
  for i, f in enumerate([64, 54, 45]): t = 26.7 + i * .5333; m.add(t, impact(1.1 + .15 * i, 1 + .3 * i), rev=.45); m.add(t, thud(1, f), rev=.3); m.add(t + .267, clap(.8), rev=.2); m.add(t, kick(1.1), rev=.03)
  m.add(28.3, whoosh(.55, 300, 11000, 1.1, True), rev=.35)
  m.add(28.9, impact(1.3, 2.4), rev=.6); m.add(28.9, thud(1.1, 46), rev=.5); m.add(28.9, pad([N('D2'), N('A2'), N('D3'), N('F3'), N('E4')], 3, 1.1), rev=.6); m.add(29.8, blip(N('D5'), .25, .8), rev=.6); m.add(29.8, blip(N('A5'), .3, .6), rev=.6)
  m.out(path, .45)

def mention3(path):
  # 150 bpm, 75 beats. Hits on the title cards, a whip into each screen of the tour, a drop on the colour cards, a lift over the ring.
  B = .4; m = Mix(30.0); b = lambda k: k * B
  for i, f in enumerate([70, 58, 48]): m.add(b(i * 1.5), impact(1 + .1 * i, 1.0), rev=.45); m.add(b(i * 1.5), thud(1, f), rev=.3); m.add(b(i * 1.5) + .3, blip(N(['D5', 'F5', 'A5'][i]), .12, .6), pan=.4, rev=.5)
  m.add(b(4.5) - .12, whoosh(.3, 300, 9000, .9), rev=.3); m.add(b(4.5), impact(1.1, 1.2), rev=.5)
  for i in range(8): m.add(b(4.5) + i * 1.6 / 30, tick(.8), pan=-.7 + .2 * i, rev=.15); m.add(b(4.5) + i * 1.6 / 30, blip(N(['D4', 'F4', 'A4', 'C5', 'D5', 'F5', 'A5', 'D6'][i]), .08, .5), pan=-.7 + .2 * i, rev=.4)
  m.add(b(5.6), pad([N('D3'), N('A3'), N('F4')], 1.0, .8), rev=.6)
  arp = ['D4', 'F4', 'A4', 'D5', 'C5', 'A4', 'F4', 'E4']; roots = ['D2', 'D2', 'Bb1', 'C2', 'F2', 'C2']
  for sc in range(6):
    t0 = b(7.5 + sc * 3); m.add(t0 - .13, whoosh(.3, 400 + 200 * sc, 10000, .9, sc % 2 == 1), pan=(-1) ** sc * .4, rev=.3); m.add(t0, impact(.7, .6), rev=.35)
    for k in range(3):
      t = t0 + k * B; m.add(t, kick(1), rev=.03); m.add(t + B / 2, clap(.7) if k == 1 else hat(.7, .06), pan=.2, rev=.15); m.add(t, bass(N(roots[sc]), .18, .9, 1.4), rev=0); m.add(t + B / 2, bass(N(roots[sc]), .18, .7, 1.4), rev=0)
      for e in range(4): m.add(t + e * B / 4, pluck(N(arp[(k * 4 + e + sc) % 8]) * (2 if sc >= 3 and e % 2 else 1), .15, .7), pan=-.5 + .33 * e, rev=.4)
    m.add(t0 + .32, blip(N('A5'), .1, .6), pan=.5, rev=.4)
  m.add(b(25.5), impact(1.3, 2.0), rev=.6); m.add(b(25.5), thud(1, 45), rev=.4); m.add(b(25.5), pad([N('D3'), N('A3'), N('D4')], 1.1, 1.0), rev=.6); m.add(b(27.9), whoosh(.24, 200, 11000, 1, True), rev=.3)
  chords = [['D4', 'F4', 'A4'], ['Bb3', 'D4', 'F4'], ['C4', 'E4', 'G4'], ['F4', 'A4', 'C5'], ['D4', 'A4', 'D5']]; rr = ['D2', 'Bb1', 'C2', 'F2', 'D2']
  for blk in range(5):
    t0 = b(28.5 + blk * 3); m.add(t0, impact(1.0, .9), rev=.4); m.add(t0, thud(.9, 60), rev=.2)
    if blk: m.add(t0 - .1, whoosh(.22, 500, 9000, .7, blk % 2 == 0), rev=.25)
    for k in range(3):
      t = t0 + k * B; m.add(t, kick(1), rev=.03); m.add(t + B / 2, clap(.85) if k % 2 == 0 else hat(.8, .07), rev=.2); m.add(t, bass(N(rr[blk]), .17, .95, 1.6), rev=0); m.add(t + B / 2, bass(N(rr[blk]), .17, .9, 1.6), rev=0)
      for e in range(4): m.add(t + e * B / 4, pluck(N(chords[blk][(e + k) % 3]) * 2, .15, .85), pan=-.4 + .27 * e, rev=.35); m.add(t + e * B / 4, hat(.4 + .3 * (e % 2), .03), pan=.4 if e % 2 else -.3, rev=.05)
  m.add(b(43.5) - .15, whoosh(.34, 250, 10000, 1), rev=.3); m.add(b(43.5), impact(1.1, 1.5), rev=.5); m.add(b(43.5), pad([N('D3'), N('A3'), N('F4'), N('C5')], 4.0, .9), rev=.6)
  for k in range(10):
    t = b(43.5) + k * B + B / 2; m.add(t, kick(.9), rev=.03); m.add(t + B / 2, hat(.6, .05), pan=.3, rev=.05); m.add(t, bass(N('D2') if k < 5 else N('Bb1'), .3, .8, 1.2), rev=0)
    for e in range(4): m.add(t + e * B / 4, pluck(N(arp[(k * 4 + e) % 8]) * 2, .16, .6), pan=-.5 + .33 * e, rev=.45)
  m.add(b(53.7), whoosh(.14, 500, 9000, .7, True), rev=.3)
  for i, f in enumerate([62, 52, 44]): m.add(b(54 + i * 3), impact(1 + .15 * i, 1.2 + .4 * i), rev=.5); m.add(b(54 + i * 3), thud(1, f), rev=.3); m.add(b(54 + i * 3) + B, kick(1), rev=.03); m.add(b(54 + i * 3) + 2 * B, clap(.9), rev=.25); m.add(b(54 + i * 3) + 2.5 * B, kick(.9), rev=.03)
  m.add(b(62.5), whoosh(.2, 200, 7000, .9, True), rev=.4)
  m.add(b(63), thud(1, 58), rev=.5); m.add(b(63), impact(1.1, 2), rev=.6); m.add(b(63), pad([N('D2'), N('A2'), N('D3'), N('F3'), N('E4')], 3.6, 1.1), rev=.6)
  for i in range(22): m.add(b(63) + .6 + i * 1.1 / 30, tick(.9), pan=rng.uniform(-.2, .2), rev=.1)
  m.add(b(63) + 1.7, blip(N('D5'), .25, .8), rev=.6); m.add(b(63) + 1.7, blip(N('A5'), .3, .5), rev=.6)
  m.out(path, .45)

def mention2(path):
  # 150 bpm, 76 beats: typing, a riser into the page, an arp while it researches, ticks while it codes, then a full beat over the fight.
  B = .4; m = Mix(30.4); b = lambda k: k * B
  m.add(b(0) + .07, thud(1, 80), rev=.4); m.add(b(1) + .07, thud(1, 60), rev=.4); m.add(b(2.4), whoosh(.3, 400, 8000), rev=.3); m.add(b(3), impact(.8), rev=.5)
  m.add(b(3), pad([N('D3'), N('A3'), N('F4')], 4.2, .7), rev=.6)
  for i in range(52): m.add(b(4.6) + i * (5.4 * B / 52), tick(.6 + .25 * (i % 4 == 0)), pan=rng.uniform(-.3, .3), rev=.08)
  for k in range(8): m.add(b(6) + k * B, bass(N('D2'), .3, .6, 1.1), rev=0)
  m.add(b(10.6), blip(N('A5'), .18, .8), rev=.5); m.add(b(11.4), blip(N('D6'), .18, .8), rev=.5)
  m.add(b(12.4), whoosh(.64, 150, 11000, 1.1), rev=.35); m.add(b(14), impact(1.2, 1.6), rev=.55); m.add(b(14), thud(1, 50), rev=.3)
  arp = ['D4', 'F4', 'A4', 'D5', 'C5', 'A4', 'F4', 'E4']; roots = ['D2', 'D2', 'Bb1', 'C2', 'D2', 'F2']
  for k in range(12):
    t = b(14) + k * B; m.add(t, bass(N(roots[k // 2]), .3, .8, 1.2), rev=0); m.add(t + B / 2, hat(.5, .05), pan=.3, rev=.05)
    if k >= 4: m.add(t, kick(.8), rev=.03)
    for e in range(4): m.add(t + e * B / 4, pluck(N(arp[(k * 4 + e) % 8]) * (2 if k >= 6 and e % 2 else 1), .16, .7), pan=-.5 + .33 * e, rev=.4)
  m.add(b(26), impact(.8, .8), rev=.4)
  for i, nn in enumerate(['A4', 'D5', 'F5']): m.add(b(26.8) + i * .55, blip(N(nn), .2, .9), pan=-.4 + .4 * i, rev=.5); m.add(b(26.8) + i * .55, thud(.7, 90 + 20 * i), rev=.3)
  for k in range(7): m.add(b(26) + k * B, bass(N('Bb1') if k < 4 else N('C2'), .3, .8, 1.2), rev=0); m.add(b(26) + k * B, kick(.7), rev=.03)
  m.add(b(32.6), whoosh(.18, 500, 9000, .7, True), rev=.3)
  for k in range(9):
    t = b(33) + k * B; m.add(t, kick(1), rev=.03); m.add(t + B / 2, hat(.7, .06), pan=.3, rev=.05); m.add(t, bass(N('D2') if k < 5 else N('F2'), .18, .9, 1.5), rev=0); m.add(t + B / 2, bass(N('D2') if k < 5 else N('F2'), .18, .7, 1.5), rev=0)
    for e in range(8): m.add(t + e * B / 8, tick(.5), pan=-.5, rev=.05)
    if k % 2: m.add(t, clap(.8), rev=.25)
  m.add(b(41.6), whoosh(.18, 500, 9000, .7, True), rev=.3); m.add(b(42), impact(.9, .9), rev=.4)
  for k in range(9):
    t = b(42) + k * B; m.add(t, kick(1), rev=.03); m.add(t + B / 2, clap(.7) if k % 2 else hat(.8, .07), rev=.2); m.add(t + B / 2, bass(N('C2'), .17, .9, 1.6), rev=0)
    for e in range(4): m.add(t + e * B / 4, pluck(N(['C4', 'E4', 'G4'][(e + k) % 3]) * 2, .15, .7), pan=-.4 + .27 * e, rev=.35)
  m.add(b(50.5), whoosh(.22, 300, 11000, 1, True), rev=.3); m.add(b(51), impact(1.2, 1.4), rev=.5)
  chords = [['D4', 'F4', 'A4'], ['Bb3', 'D4', 'F4'], ['C4', 'E4', 'G4'], ['D4', 'A4', 'D5']]; rr = ['D2', 'Bb1', 'C2', 'D2']
  for k in range(13):
    t = b(51) + k * B; w = min(3, k // 3); m.add(t, kick(1), rev=.03); m.add(t + B / 2, clap(.8) if k % 2 else hat(.8, .07), rev=.2); m.add(t, bass(N(rr[w]), .17, .9, 1.6), rev=0); m.add(t + B / 2, bass(N(rr[w]), .17, .9, 1.6), rev=0)
    for e in range(4): m.add(t + e * B / 4, pluck(N(chords[w][(e + k) % 3]) * 2, .15, .85), pan=-.4 + .27 * e, rev=.35); m.add(t + e * B / 4, hat(.4 + .3 * (e % 2), .03), pan=.4 if e % 2 else -.3, rev=.05)
  for i in range(6): t = b(51) + i * 26 / 30; m.add(t, impact(.7, .6), rev=.35); m.add(t, thud(.8, 70), rev=.2)
  for i, f in enumerate([62, 54, 46]): m.add(b(64 + i), impact(.9 + .15 * i, 1.1 + .4 * i), rev=.5); m.add(b(64 + i), thud(.9, f + 30), rev=.3)
  m.add(b(67.4), whoosh(.3, 300, 9000, .7, True), rev=.3); m.add(b(68), whoosh(.4, 200, 7000, .9, True), rev=.4)
  m.add(b(69), impact(1.1, 2), rev=.6); m.add(b(69), pad([N('D3'), N('A3'), N('D4'), N('F4')], 1.0, 1.2), rev=.6)
  m.add(b(70.5), thud(1, 58), rev=.5); m.add(b(70.5), pad([N('D2'), N('A2'), N('D3'), N('F3'), N('E4')], 2.2, 1.1), rev=.6)
  for i in range(22): m.add(b(70.5) + .5 + i * 1.1 / 30, tick(.9), pan=rng.uniform(-.2, .2), rev=.1)
  m.add(b(70.5) + 1.5, blip(N('D5'), .25, .8), rev=.6); m.add(b(70.5) + 1.5, blip(N('A5'), .3, .5), rev=.6)
  m.out(path, .45)

def mention(path):
  # 150 bpm: typing ticks, a riser into the dive through the post, an arp while the browsers work, then four-on-the-floor over the game.
  B = .4; m = Mix(21.6); b = lambda k: k * B
  m.add(b(0) + .07, thud(1, 80), rev=.4); m.add(b(1.5) + .03, thud(1, 60), rev=.4); m.add(b(3.4), whoosh(.3, 400, 8000), rev=.3); m.add(b(4), impact(.9), rev=.5)
  for i in range(39): m.add(b(4.4) + i * (3.6 * B / 39), tick(.7 + .2 * (i % 3 == 0)), pan=rng.uniform(-.3, .3), rev=.08)
  m.add(b(4), pad([N('D3'), N('A3'), N('F4')], 3.2, .7), rev=.6); m.add(b(8), blip(N('D5'), .2, .8), rev=.5)
  m.add(b(8.6), whoosh(1.36, 120, 11000, 1.1), rev=.35); m.add(b(12), impact(1.2, 1.6), rev=.55); m.add(b(12), thud(1, 50), rev=.3)
  arp = ['D4', 'F4', 'A4', 'D5', 'C5', 'A4', 'F4', 'E4']; roots = ['D2', 'D2', 'Bb1', 'C2', 'D2']
  for k in range(20):
    t = b(12) + k * B / 2 * 2
    if k >= 2 and k < 20:
      for e in range(4): m.add(b(12) + k * B + e * B / 4, pluck(N(arp[(k * 4 + e) % 8]) * (2 if k >= 6 and e % 2 else 1), .16, .7), pan=-.5 + .33 * e, rev=.4)
    if k < 10: m.add(b(12) + k * B, bass(N(roots[k // 2]), .3, .8, 1.2), rev=0); m.add(b(12) + k * B + B / 2, hat(.5, .05), pan=.3, rev=.05)
  for at in (.33, 1.83, 3.33): m.add(b(12) + at, blip(N('A5'), .1, .7), pan=.4, rev=.4); m.add(b(12) + at, whoosh(.25, 600, 5000, .5), rev=.2)
  m.add(b(21.5), whoosh(.22, 500, 9000, .8, True), rev=.3); m.add(b(22), impact(1, 1), rev=.5)
  for k in range(8):
    t = b(22) + k * B; m.add(t, kick(1), rev=.03); m.add(t + B / 2, hat(.7, .06), pan=.3, rev=.05); m.add(t, bass(N('D2') if k < 4 else N('F2'), .18, .9, 1.5), rev=0); m.add(t + B / 2, bass(N('D2') if k < 4 else N('F2'), .18, .7, 1.5), rev=0)
    for e in range(8): m.add(t + e * B / 8, tick(.45), pan=-.5, rev=.05)
    if k % 2: m.add(t, clap(.8), rev=.25)
  for i in range(5): m.add(b(22) + i * 1.52 * B, blip(N(['D5', 'F5', 'A5', 'C6', 'D6'][i]), .14, .8), pan=.5, rev=.45)
  chords = [['D4', 'F4', 'A4'], ['Bb3', 'D4', 'F4'], ['C4', 'E4', 'G4'], ['D4', 'A4', 'D5']]; rr = ['D2', 'Bb1', 'C2', 'D2']
  for w in range(4):
    t0 = b(30) + w * 3 * B; m.add(t0 - .12, whoosh(.36, 400 + 300 * w, 10000, .9, w % 2 == 1), pan=(-1) ** w * .35, rev=.3); m.add(t0, impact(.8, .8), rev=.4)
    for k in range(3):
      t = t0 + k * B; m.add(t, kick(1), rev=.03); m.add(t + B / 2, clap(.75) if k == 1 else hat(.8, .07), rev=.2); m.add(t + B / 2, bass(N(rr[w]), .17, .9, 1.6), rev=0)
      for e in range(4): m.add(t + e * B / 4, pluck(N(chords[w][(e + k) % 3]) * 2, .15, .8), pan=-.4 + .27 * e, rev=.35); m.add(t + e * B / 4, hat(.4 + .3 * (e % 2), .03), pan=.4 if e % 2 else -.3, rev=.05)
    for j in range(3): m.add(t0 + (4 + 9 * j) / 30, blip(N(['A5', 'D6', 'F6'][j]), .1, .75), pan=.5, rev=.45)
  for i, f in enumerate([62, 54, 46]): m.add(b(42 + i), impact(.9 + .15 * i, 1.1 + .4 * i), rev=.5); m.add(b(42 + i), thud(.9, f + 30), rev=.3)
  m.add(b(45.4), whoosh(.3, 300, 9000, .7, True), rev=.3); m.add(b(46), whoosh(.4, 200, 7000, .9, True), rev=.4)
  m.add(b(47), impact(1.1, 2), rev=.6); m.add(b(47), pad([N('D3'), N('A3'), N('D4'), N('F4')], 1.0, 1.2), rev=.6)
  m.add(b(48.5), thud(1, 58), rev=.5); m.add(b(48.5), pad([N('D2'), N('A2'), N('D3'), N('F3'), N('E4')], 2.2, 1.1), rev=.6)
  for i in range(22): m.add(b(48.5) + .5 + i * 1.1 / 30, tick(.9), pan=rng.uniform(-.2, .2), rev=.1)
  m.add(b(48.5) + 1.5, blip(N('D5'), .25, .8), rev=.6); m.add(b(48.5) + 1.5, blip(N('A5'), .3, .5), rev=.6)
  m.out(path, .45)

def kits(path):
  # 120 bpm: one chord per world, a blip for every piece that pops in.
  B = .5; m = Mix(22.5); b = lambda k: k * B
  m.add(b(0) + .07, thud(1, 70), rev=.4); m.add(b(1) + .07, thud(1, 95), rev=.4); m.add(b(2.35), whoosh(.45, 300, 7000), rev=.3); m.add(b(3), impact(1), rev=.5)
  roots = ['A1', 'F1', 'D2', 'C2', 'E2', 'A1']; chords = [['A3', 'C4', 'E4'], ['F3', 'A3', 'C4'], ['D4', 'F4', 'A4'], ['C4', 'E4', 'G4'], ['E4', 'G4', 'B4'], ['A3', 'E4', 'A4']]
  scale = ['A4', 'C5', 'D5', 'E5', 'G5', 'A5', 'C6']
  for w in range(6):
    t0 = b(3) + w * 2.5
    for k in range(5):
      t = t0 + k * B; m.add(t, kick(1), rev=.03)
      if k % 2: m.add(t, clap(.9), rev=.25)
      for e in range(4): m.add(t + e * .125, hat(.5 + .4 * (e % 2), .04 + .05 * (e == 2)), pan=.35 if e % 2 else -.2, rev=.05); m.add(t + e * .125, pluck(N(chords[w][(e + k) % 3]) * (2 if e == 3 else 1), .2, .8), pan=-.4 + .27 * e, rev=.35)
      for e in range(2): m.add(t + e * .25, bass(N(roots[w]), .23, .9, 1.4), rev=0)
    for j in range(7):
      t = t0 + (-4 + 11 * j) / 30
      if t > t0: m.add(t, blip(N(scale[j]), .12, .8), pan=.5, rev=.45); m.add(t, tick(.8), pan=.5, rev=.1)
    if w: m.add(t0 - .15, whoosh(.42, 400 + 300 * w, 9000, .8, w % 2 == 0), pan=(-1) ** w * .3, rev=.3)
  for i, f in enumerate([60, 52, 44]): m.add(b(33 + i), impact(.9 + .15 * i, 1.2 + .5 * i), rev=.5); m.add(b(33 + i), thud(.9, f + 30), rev=.3)
  m.add(b(36.35), whoosh(.38, 300, 9000, .7, True), rev=.3); m.add(b(37), whoosh(.5, 200, 7000, .9, True), rev=.4)
  m.add(b(38), impact(1.1, 2), rev=.6); m.add(b(38), pad([N('A3'), N('C4'), N('E4'), N('B4')], 1.4, 1.2), rev=.6)
  m.add(b(39.5), thud(1, 60), rev=.5); m.add(b(39.5), pad([N('A2'), N('E3'), N('A3'), N('C4'), N('B4')], 3.2, 1.1), rev=.6)
  for i in range(28): m.add(b(39.5) + .6 + i * 1.1 / 30, tick(.9), pan=rng.uniform(-.2, .2), rev=.1)
  m.add(b(39.5) + 1.9, blip(N('A5'), .25, .8), rev=.6); m.add(b(39.5) + 1.9, blip(N('E6'), .3, .5), rev=.6)
  m.out(path, .45)
dict(tour=tour, mention3=mention3, mention2=mention2, mention=mention, kits=kits, newui2=newui2, newui=newui, sfirst2=sfirst2, sfirst=sfirst, model=model, dogefast=dogefast, doge=doge, cams=cams, lvl=lvl, prop=prop, v2=v2, main=main, teaser=teaser, worlds=worlds, fuel=fuel, votes=votes, expand=expand, code=code, own=own, studio=studio, launch=launch, walk=walk, cutdemo=cutdemo)[sys.argv[1]](sys.argv[2])
