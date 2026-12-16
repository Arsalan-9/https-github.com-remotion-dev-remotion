// Synthesizes the 15-second ambient score for the claymation short film.
// Pure Node.js — no dependencies. Output: public/audio/score.wav (44.1kHz stereo 16-bit)
//
// Design:
//   0.0-11.0s  Low strings drone (A minor), engine rumble + crowd murmur (0-8s),
//              soft footsteps (0.5-3.8s), door slam @6.6s, convoy dust whoosh (6.9-8.4s)
//   11.0-11.45 SILENCE — the moment the hand touches the shoulder
//   11.45-15s  Quiet reverent choir hum (A major) with a soft shimmer

import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, '..', 'public', 'audio', 'score.wav');

const SR = 44100;
const DUR = 15.0;
const N = Math.round(SR * DUR);

const L = new Float64Array(N);
const R = new Float64Array(N);

// ---------- deterministic noise ----------
let seedState = 987654321;
const white = () => {
  seedState = (seedState * 1103515245 + 12345) & 0x7fffffff;
  return (seedState / 0x3fffffff) - 1;
};

// ---------- helpers ----------
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smoothstep = (x) => x * x * (3 - 2 * x);
// piecewise-linear envelope over [[t,v],...]
const envAt = (t, pts) => {
  if (t <= pts[0][0]) return pts[0][1];
  for (let i = 0; i < pts.length - 1; i++) {
    const [t0, v0] = pts[i];
    const [t1, v1] = pts[i + 1];
    if (t >= t0 && t <= t1) {
      const f = t1 === t0 ? 1 : (t - t0) / (t1 - t0);
      return v0 + (v1 - v0) * smoothstep(f);
    }
  }
  return pts[pts.length - 1][1];
};

const lowpassInPlace = (buf, cutoff) => {
  const a = 1 - Math.exp((-2 * Math.PI * cutoff) / SR);
  let y = 0;
  for (let i = 0; i < buf.length; i++) {
    y += a * (buf[i] - y);
    buf[i] = y;
  }
};
const highpassInPlace = (buf, cutoff) => {
  const a = 1 - Math.exp((-2 * Math.PI * cutoff) / SR);
  let y = 0;
  for (let i = 0; i < buf.length; i++) {
    y += a * (buf[i] - y);
    buf[i] -= y;
  }
};

const mixMono = (buf, gainL, gainR, envFn) => {
  for (let i = 0; i < N; i++) {
    const t = i / SR;
    const e = envFn(t);
    if (e === 0) continue;
    const s = buf[i] * e;
    L[i] += s * gainL;
    R[i] += s * gainR;
  }
};

// ================= 1. low strings drone (A minor) =================
{
  const buf = new Float64Array(N);
  const voices = [
    {f: 55.0, g: 1.0, det: 1.0},     // A1
    {f: 82.41, g: 0.7, det: 1.0004}, // E2
    {f: 110.0, g: 0.9, det: 0.9997}, // A2
    {f: 130.81, g: 0.5, det: 1.0002}, // C3
    {f: 164.81, g: 0.55, det: 0.9998}, // E3
  ];
  for (const v of voices) {
    const f0 = v.f * v.det;
    for (let i = 0; i < N; i++) {
      const t = i / SR;
      const vib = 1 + 0.0022 * Math.sin(2 * Math.PI * 0.7 * t + v.f);
      let s = 0;
      for (let k = 1; k <= 7; k++) {
        const fk = f0 * k * vib;
        if (fk > 3200) break;
        s += Math.sin(2 * Math.PI * fk * t + k * 1.93 + v.f) / Math.pow(k, 1.7);
      }
      buf[i] += s * v.g * 0.16;
    }
  }
  lowpassInPlace(buf, 460);
  mixMono(buf, 0.42, 0.43, (t) =>
    envAt(t, [[0, 0], [1.4, 0.85], [3.5, 1.0], [8.8, 0.9], [10.2, 0.55], [11.0, 0]]) *
    (0.92 + 0.08 * Math.sin(2 * Math.PI * 0.11 * t))
  );
}

// ================= 2. high string whisper =================
{
  const buf = new Float64Array(N);
  for (const f of [220.0, 329.63]) {
    for (let i = 0; i < N; i++) {
      const t = i / SR;
      const vib = 1 + 0.003 * Math.sin(2 * Math.PI * 0.55 * t + f);
      buf[i] +=
        (Math.sin(2 * Math.PI * f * vib * t) * 0.6 +
          Math.sin(2 * Math.PI * f * 2 * vib * t) * 0.15) *
        0.09;
    }
  }
  lowpassInPlace(buf, 1800);
  mixMono(buf, 0.45, 0.43, (t) => envAt(t, [[0, 0], [1.8, 0.7], [6.5, 1.0], [9.5, 0.5], [10.6, 0]]));
}

// ================= 3. engine rumble =================
{
  const buf = new Float64Array(N);
  let acc = 0;
  for (let i = 0; i < N; i++) {
    acc = acc * 0.997 + white() * 0.055;
    buf[i] = acc * 9;
  }
  lowpassInPlace(buf, 130);
  // second layer for body
  const buf2 = new Float64Array(N);
  acc = 0;
  for (let i = 0; i < N; i++) {
    acc = acc * 0.995 + white() * 0.05;
    buf2[i] = acc * 7;
  }
  lowpassInPlace(buf2, 260);
  for (let i = 0; i < N; i++) buf[i] = buf[i] * 0.8 + buf2[i] * 0.35;
  mixMono(buf, 0.42, 0.41, (t) =>
    envAt(t, [[0, 0], [0.6, 0.9], [3.0, 1.0], [6.2, 1.0], [7.4, 0.75], [8.3, 0]]) *
    (0.82 + 0.18 * Math.sin(2 * Math.PI * 2.3 * t) * Math.sin(2 * Math.PI * 0.37 * t))
  );
}

// ================= 4. crowd murmur =================
{
  const mk = (panSeed) => {
    const buf = new Float64Array(N);
    for (let i = 0; i < N; i++) buf[i] = white();
    highpassInPlace(buf, 320);
    lowpassInPlace(buf, 1500);
    // slow random amplitude walk (murmuring)
    let target = 0.7;
    let cur = 0.7;
    for (let i = 0; i < N; i++) {
      if (i % Math.floor(SR * 0.22) === 0) target = 0.45 + 0.55 * Math.abs(white() * 0.5 + 0.5) + panSeed * 0.02;
      cur += (target - cur) * 0.0006;
      buf[i] *= cur;
    }
    return buf;
  };
  const bufL = mk(0);
  const bufR = mk(1);
  for (let i = 0; i < N; i++) {
    const t = i / SR;
    const e = envAt(t, [[0, 0], [0.9, 0.8], [4.5, 1.0], [6.3, 0.9], [7.6, 0.4], [8.1, 0]]);
    L[i] += bufL[i] * e * 0.075;
    R[i] += bufR[i] * e * 0.075;
  }
}

// ================= 5. footsteps on clay (0.5-3.8s) =================
{
  const steps = [0.55, 1.12, 1.68, 2.27, 2.85, 3.42];
  for (const ts of steps) {
    const i0 = Math.round(ts * SR);
    for (let i = i0; i < Math.min(i0 + Math.round(SR * 0.22), N); i++) {
      const t = (i - i0) / SR;
      const f = 95 - 40 * t * 4;
      const thud = Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 22);
      const scuff = white() * Math.exp(-t * 45) * 0.35;
      const s = (thud * 0.8 + scuff) * 0.22;
      L[i] += s * 0.95;
      R[i] += s * 1.05;
    }
  }
}

// ================= 6. door slam @6.6s =================
{
  const ts = 6.62;
  const i0 = Math.round(ts * SR);
  for (let i = i0; i < Math.min(i0 + Math.round(SR * 0.5), N); i++) {
    const t = (i - i0) / SR;
    const thud = Math.sin(2 * Math.PI * (72 - 30 * t * 3) * t) * Math.exp(-t * 11);
    let click = white() * Math.exp(-t * 60);
    const s = (thud * 1.0 + click * 0.45) * 0.45;
    L[i] += s;
    R[i] += s * 0.92;
  }
}

// ================= 7. convoy dust whoosh (6.9-8.4s) =================
{
  const mk = () => {
    const buf = new Float64Array(N);
    for (let i = 0; i < N; i++) buf[i] = white();
    highpassInPlace(buf, 420);
    lowpassInPlace(buf, 2800);
    return buf;
  };
  const bufL = mk();
  const bufR = mk();
  for (let i = 0; i < N; i++) {
    const t = i / SR;
    const e = envAt(t, [[6.85, 0], [7.45, 0.85], [7.9, 1.0], [8.5, 0]]);
    if (e === 0) continue;
    L[i] += bufL[i] * e * 0.16;
    R[i] += bufR[i] * e * 0.17;
  }
}

// ================= 8. reverent choir hum (11.45-15s, A major) =================
{
  const voices = [
    {f: 110.0, g: 1.0},    // A2
    {f: 138.59, g: 0.75},  // C#3
    {f: 164.81, g: 0.8},   // E3
    {f: 220.0, g: 0.85},   // A3
    {f: 277.18, g: 0.5},   // C#4
    {f: 329.63, g: 0.42},  // E4
    {f: 440.0, g: 0.22},   // A4 shimmer
  ];
  const mk = (detune) => {
    const buf = new Float64Array(N);
    for (const v of voices) {
      const f0 = v.f * detune;
      for (let i = 0; i < N; i++) {
        const t = i / SR;
        const vib = 1 + 0.0032 * Math.sin(2 * Math.PI * 4.7 * t + v.f * 0.11);
        let s = Math.sin(2 * Math.PI * f0 * vib * t + v.f);
        s += 0.32 * Math.sin(2 * Math.PI * f0 * 2 * vib * t + v.f * 1.7);
        s += 0.12 * Math.sin(2 * Math.PI * f0 * 3 * vib * t + v.f * 2.3);
        // breathy vowel formant
        s += 0.05 * Math.sin(2 * Math.PI * f0 * 4.2 * vib * t + v.f * 3.1);
        buf[i] += s * v.g * 0.075;
      }
    }
    return buf;
  };
  const bufL = mk(1.0007);
  const bufR = mk(0.9993);
  lowpassInPlace(bufL, 2600);
  lowpassInPlace(bufR, 2600);
  for (let i = 0; i < N; i++) {
    const t = i / SR;
    const e = envAt(t, [[11.45, 0], [12.9, 0.85], [14.1, 1.0], [14.75, 0.95], [15.0, 0.9]]);
    if (e === 0) continue;
    const swell = 0.94 + 0.06 * Math.sin(2 * Math.PI * 0.35 * (t - 11.45));
    L[i] += bufL[i] * e * swell * 0.72;
    R[i] += bufR[i] * e * swell * 0.72;
  }
  // faint airy noise under the choir (breath of light)
  const air = new Float64Array(N);
  for (let i = 0; i < N; i++) air[i] = white();
  highpassInPlace(air, 900);
  lowpassInPlace(air, 2600);
  for (let i = 0; i < N; i++) {
    const t = i / SR;
    const e = envAt(t, [[11.6, 0], [13.0, 0.6], [14.4, 0.8], [15.0, 0.6]]);
    if (e === 0) continue;
    L[i] += air[i] * e * 0.035;
    R[i] += air[i] * e * 0.038;
  }
}

// ================= master =================
{
  // gentle fade in / out to avoid clicks
  for (let i = 0; i < N; i++) {
    const t = i / SR;
    const master = envAt(t, [[0, 0], [0.06, 1], [14.86, 1], [15.0, 0]]);
    L[i] *= master;
    R[i] *= master;
  }
  // soft clip + normalize
  let peak = 0;
  for (let i = 0; i < N; i++) {
    L[i] = Math.tanh(L[i]);
    R[i] = Math.tanh(R[i]);
    peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  }
  const norm = peak > 0.86 ? 0.86 / peak : 1;
  for (let i = 0; i < N; i++) {
    L[i] *= norm;
    R[i] *= norm;
  }
}

// ================= write WAV =================
const bytesPerSample = 2;
const channels = 2;
const dataSize = N * channels * bytesPerSample;
const buf = Buffer.alloc(44 + dataSize);
buf.write('RIFF', 0);
buf.writeUInt32LE(36 + dataSize, 4);
buf.write('WAVE', 8);
buf.write('fmt ', 12);
buf.writeUInt32LE(16, 16);
buf.writeUInt16LE(1, 20); // PCM
buf.writeUInt16LE(channels, 22);
buf.writeUInt32LE(SR, 24);
buf.writeUInt32LE(SR * channels * bytesPerSample, 28);
buf.writeUInt16LE(channels * bytesPerSample, 32);
buf.writeUInt16LE(16, 34);
buf.write('data', 36);
buf.writeUInt32LE(dataSize, 40);
for (let i = 0; i < N; i++) {
  buf.writeInt16LE(Math.round(clamp(L[i], -1, 1) * 32767), 44 + i * 4);
  buf.writeInt16LE(Math.round(clamp(R[i], -1, 1) * 32767), 44 + i * 4 + 2);
}
fs.mkdirSync(path.dirname(OUT), {recursive: true});
fs.writeFileSync(OUT, buf);
console.log(`Wrote ${OUT} (${(buf.length / 1e6).toFixed(2)} MB, ${DUR}s @ ${SR}Hz stereo)`);
