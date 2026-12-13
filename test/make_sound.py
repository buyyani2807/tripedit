"""Clips with known sounds for the sound-moment test: laughter, a spoken line, sea waves, a cheering crowd, and a
steady hum that must NOT count as a moment. Synthetic (harmonic voice with formants, filtered noise), 16-bit WAV
muxed into short WebM clips with ffmpeg.  usage: python3 test/make_sound.py /tmp/sound"""
import sys, os, subprocess, wave, numpy as np
out = sys.argv[1] if len(sys.argv) > 1 else '/tmp/sound'; os.makedirs(out, exist_ok=True)
SR = 48000; rng = np.random.default_rng(7)
def voice(dur, f0, formants=(700, 1200, 2600)):
    t = np.arange(int(dur * SR)) / SR; f = f0 * (1 + 0.03 * np.sin(2 * np.pi * 5 * t)); ph = 2 * np.pi * np.cumsum(f) / SR
    y = np.zeros_like(t)
    for h in range(1, 30):
        fh = f0 * h
        if fh > 7000: break
        g = sum(np.exp(-((fh - F) / (90 + F * 0.06)) ** 2) for F in formants) + 0.02
        y += g / h ** 0.6 * np.sin(h * ph)
    return y / (np.abs(y).max() + 1e-9)
def env(n, a=0.01, r=0.03):
    e = np.ones(n); na, nr = int(a * SR), int(r * SR); e[:na] = np.linspace(0, 1, na); e[-nr:] = np.linspace(1, 0, nr); return e
def bg(dur, lvl=0.003): return lvl * rng.standard_normal(int(dur * SR))
def place(y, x, at): i = int(at * SR); y[i:i + len(x)] += x[:len(y) - i]
def laugh(dur=6):
    y = bg(dur)
    for k in range(9):  # "ha ha ha": ~5 pulses a second, falling pitch and level
        n = voice(0.11, 300 - 12 * k, (800, 1250, 2700)); place(y, 0.6 * (1 - k * 0.06) * n * env(len(n)), 2.0 + k * 0.2)
    return y
def speech(dur=7):
    y = bg(dur); t = 1.2
    vowels = [(700, 1200, 2600), (300, 2300, 3000), (500, 900, 2500), (400, 1900, 2600), (650, 1700, 2500)]
    for k, d in enumerate([0.18, 0.26, 0.14, 0.3, 0.2, 0.12, 0.24, 0.35, 0.16, 0.22, 0.28]):
        n = voice(d, 130 + 25 * np.sin(k), vowels[k % 5]); place(y, 0.45 * n * env(len(n), 0.02, 0.04), t); t += d + [0.06, 0.12, 0.04, 0.2, 0.09][k % 5]
        if k == 5: t += 0.45
    return y
def waves(dur=9):
    # surf: pink-ish noise (more energy low, but broadband up to ~8 kHz) swelling and falling every ~5 s
    n = int(dur * SR); sp = np.fft.rfft(rng.standard_normal(n)); fr = np.fft.rfftfreq(n, 1 / SR)
    sp *= np.where((fr > 60) & (fr < 8000), 1 / np.sqrt(np.maximum(fr, 60)), 0); w = np.fft.irfft(sp, n); w /= np.abs(w).max()
    t = np.arange(n) / SR; return 0.35 * w * (0.35 + 0.65 * (0.5 + 0.5 * np.sin(2 * np.pi * 0.18 * t - 1.2)) ** 2)
def crowd(dur=7):
    y = bg(dur); n = int(3.2 * SR); w = rng.standard_normal(n)
    sp = np.fft.rfft(w); fr = np.fft.rfftfreq(n, 1 / SR); sp[(fr < 500) | (fr > 5000)] = 0; w = np.fft.irfft(sp, n); w /= np.abs(w).max()
    jit = np.repeat(0.6 + 0.4 * rng.random(n // 2400 + 1), 2400)[:n]; place(y, 0.5 * w * jit * env(n, 0.3, 0.6), 2.0); return y
def hum(dur=6):
    t = np.arange(int(dur * SR)) / SR; return 0.2 * np.sin(2 * np.pi * 220 * t) + bg(dur)
clips = [('VID_3001_laugh', laugh, 'orange'), ('VID_3002_speech', speech, 'teal'), ('VID_3003_waves', waves, 'navy'), ('VID_3004_crowd', crowd, 'purple'), ('VID_3005_hum', hum, 'gray')]
for name, fn, col in clips:
    y = fn(); y = np.clip(y, -1, 1); wav = f'{out}/{name}.wav'
    with wave.open(wav, 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((y * 32000).astype('<i2').tobytes())
    d = len(y) / SR
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'lavfi', '-i', f'color=c={col}:s=640x360:d={d}:r=25,drawbox=x=t*80:y=120:w=120:h=120:color=white:t=fill', '-i', wav, '-shortest', '-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-b:v', '400k', '-c:a', 'libopus', f'{out}/{name}.webm'], check=True)
    os.remove(wav)
print('sound clips ready in', out)
