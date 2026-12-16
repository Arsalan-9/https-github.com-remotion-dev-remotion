import React, {useEffect, useState} from 'react';
import {
  AbsoluteFill,
  Audio,
  Easing,
  Img,
  Sequence,
  continueRender,
  delayRender,
  interpolate,
  staticFile,
  useCurrentFrame,
} from 'remotion';

// ---------------------------------------------------------------------------
// Stop-motion feel: all motion is quantized to 12fps "steps" over a 30fps
// timeline (STEP = 2.5), and each step gets a tiny random "boil" offset —
// the handmade wobble of clay animation shot on ones-and-twos.
// ---------------------------------------------------------------------------
const STEP = 2.5;
const FPS = 30;

const hash = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
};
const smoothNoise = (x: number): number => {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return hash(i) * (1 - u) + hash(i + 1) * u;
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const stepFrame = (frame: number) => Math.floor(frame / STEP) * STEP;

// --- film grain (SVG fractal noise) ---
const NOISE_FINE =
  `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='320' height='320'%3E` +
  `%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.92' numOctaves='2' stitchTiles='stitch'/%3E` +
  `%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E` +
  `%3Crect width='320' height='320' filter='url(%23n)'/%3E%3C/svg%3E")`;
const NOISE_COARSE =
  `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='240'%3E` +
  `%3Cfilter id='m'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.38' numOctaves='2' stitchTiles='stitch'/%3E` +
  `%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E` +
  `%3Crect width='240' height='240' filter='url(%23m)'/%3E%3C/svg%3E")`;

type GradeLayer = {
  color: string;
  blend: React.CSSProperties['mixBlendMode'];
  from: number;
  to: number;
};

type ShotProps = {
  src: string;
  durationInFrames: number;
  scale: [number, number];
  posX: [number, number]; // % of width, image shift (negative = camera pans right)
  posY: [number, number]; // % of height, image shift downward (positive = camera tilts up)
  focus: [number, number]; // transform-origin, %
  handheld?: number; // 0..1
  fadeIn?: number;
  fadeOut?: number;
  grade?: GradeLayer[];
  glow?: [number, number]; // radial golden glow opacity ramp
};

const Shot: React.FC<ShotProps> = ({
  src,
  durationInFrames,
  scale,
  posX,
  posY,
  focus,
  handheld = 0,
  fadeIn = 0,
  fadeOut = 0,
  grade = [],
  glow,
}) => {
  const frame = useCurrentFrame();
  const sf = stepFrame(frame);
  const t = Math.min(1, Math.max(0, sf / durationInFrames));

  // camera (stepped)
  const camScale = lerp(scale[0], scale[1], t);
  let camX = lerp(posX[0], posX[1], t);
  let camY = lerp(posY[0], posY[1], t);
  let rot = 0;

  // handheld drift (low frequency, stepped) + per-step clay boil
  const drift = handheld;
  camX += (smoothNoise(sf / 11) - 0.5) * 3.4 * drift + (hash(sf + 3) - 0.5) * 0.14 * (1 + drift * 3);
  camY += (smoothNoise(sf / 13 + 50) - 0.5) * 3.0 * drift + (hash(sf + 61) - 0.5) * 0.14 * (1 + drift * 3);
  rot += (smoothNoise(sf / 17 + 90) - 0.5) * 0.8 * drift + (hash(sf + 17) - 0.5) * 0.16;

  // opacity (stepped too — stop motion cuts are hard)
  let opacity = 1;
  if (fadeIn > 0) {
    opacity *= Math.min(1, sf / fadeIn);
  }
  if (fadeOut > 0) {
    opacity *= Math.min(1, Math.max(0, (durationInFrames - sf) / fadeOut));
  }

  return (
    <AbsoluteFill style={{backgroundColor: 'black', overflow: 'hidden', opacity}}>
      <AbsoluteFill style={{overflow: 'hidden'}}>
        <Img
          src={staticFile(src)}
          style={{
            width: '104%',
            height: '104%',
            position: 'absolute',
            left: '-2%',
            top: '-2%',
            objectFit: 'cover',
            transform: `translate(${camX}%, ${camY}%) rotate(${rot}deg) scale(${camScale})`,
            transformOrigin: `${focus[0]}% ${focus[1]}%`,
          }}
        />
      </AbsoluteFill>
      {grade.map((g, i) => (
        <AbsoluteFill
          key={i}
          style={{
            backgroundColor: g.color,
            mixBlendMode: g.blend,
            opacity: lerp(g.from, g.to, t),
          }}
        />
      ))}
      {glow ? (
        <AbsoluteFill
          style={{
            background:
              'radial-gradient(ellipse 90% 75% at 50% 16%, rgba(255,205,125,0.9) 0%, rgba(255,175,85,0.35) 38%, rgba(255,150,60,0) 68%)',
            mixBlendMode: 'screen',
            opacity: lerp(glow[0], glow[1], t),
          }}
        />
      ) : null}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Global overlays
// ---------------------------------------------------------------------------
const Grain: React.FC = () => {
  const frame = useCurrentFrame();
  const sf = stepFrame(frame);
  const gx = Math.floor(hash(sf + 5) * 320);
  const gy = Math.floor(hash(sf + 29) * 320);
  return (
    <>
      <AbsoluteFill
        style={{
          backgroundImage: NOISE_FINE,
          backgroundSize: '320px 320px',
          backgroundPosition: `${gx}px ${gy}px`,
          opacity: 0.13,
          mixBlendMode: 'overlay',
        }}
      />
      <AbsoluteFill
        style={{
          backgroundImage: NOISE_COARSE,
          backgroundSize: '240px 240px',
          backgroundPosition: `${gy}px ${gx}px`,
          opacity: 0.07,
          mixBlendMode: 'soft-light',
        }}
      />
    </>
  );
};

const Vignette: React.FC = () => (
  <AbsoluteFill
    style={{
      background:
        'radial-gradient(ellipse 80% 80% at 50% 47%, rgba(0,0,0,0) 40%, rgba(12,7,3,0.26) 72%, rgba(10,5,2,0.6) 100%)',
    }}
  />
);

const TitleCard: React.FC = () => {
  const frame = useCurrentFrame();
  const op = interpolate(frame, [422, 433], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.quad),
  });
  const y = interpolate(frame, [422, 440], [30, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });
  const ruleW = interpolate(frame, [427, 442], [0, 240], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });
  return (
    <AbsoluteFill style={{justifyContent: 'flex-start', alignItems: 'center'}}>
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(ellipse 44% 30% at 50% 40%, rgba(38,20,7,0.52) 0%, rgba(38,20,7,0.3) 48%, rgba(38,20,7,0) 74%)',
          opacity: op * 0.95,
        }}
      />
      <div
        style={{
          marginTop: '20%',
          opacity: op,
          transform: `translateY(${y}px)`,
          textAlign: 'center',
        }}
      >
        <div
          style={{
            fontFamily: 'Nastaliq, serif',
            fontSize: 182,
            lineHeight: 1.9,
            color: '#f9ecc9',
            textShadow:
              '0 0 26px rgba(255,205,125,0.9), 0 0 90px rgba(255,175,95,0.55), 0 3px 18px rgba(60,30,5,0.6)',
            direction: 'rtl',
          }}
        >
          امید
        </div>
        <div
          style={{
            width: ruleW,
            height: 3,
            margin: '2px auto 0',
            borderRadius: 2,
            background:
              'linear-gradient(90deg, rgba(249,236,201,0) 0%, rgba(249,236,201,0.85) 50%, rgba(249,236,201,0) 100%)',
            boxShadow: '0 0 18px rgba(255,205,125,0.7)',
          }}
        />
      </div>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Film
// ---------------------------------------------------------------------------
const warm = (from: number, to: number): GradeLayer => ({
  color: 'rgba(255,178,96,1)',
  blend: 'overlay',
  from,
  to,
});

export const Film: React.FC = () => {
  const frame = useCurrentFrame();

  // load Nastaliq font before rendering
  const [handle] = useState(() => delayRender('load-nastaliq'));
  useEffect(() => {
    const face = new FontFace(
      'Nastaliq',
      `url(${staticFile('fonts/Nastaliq.woff2')}) format('woff2'), url(${staticFile(
        'fonts/Nastaliq.woff'
      )}) format('woff')`
    );
    face
      .load()
      .then((f) => {
        document.fonts.add(f);
        return document.fonts.ready;
      })
      .then(() => continueRender(handle))
      .catch(() => continueRender(handle));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // global fades
  const fadeFromBlack = interpolate(frame, [0, 7], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const fadeToBlack = interpolate(frame, [443, 450], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill style={{backgroundColor: '#070503'}}>
      {/* ---------- SHOT 1 (0-4s): wide establishing, slow push-in ---------- */}
      <Sequence from={0} durationInFrames={120} layout="none">
        <Shot
          src="img/shot1.png"
          durationInFrames={120}
          scale={[1.06, 1.15]}
          posX={[0, -0.6]}
          posY={[0, 0.6]}
          focus={[52, 54]}
          fadeIn={7}
          grade={[warm(0.1, 0.14), {color: 'rgba(255,120,40,1)', blend: 'soft-light', from: 0.1, to: 0.16}]}
        />
      </Sequence>

      {/* ---------- SHOT 2a (4-6s): boy reaches, guard shrugs him aside ---------- */}
      <Sequence from={120} durationInFrames={60} layout="none">
        <Shot
          src="img/shot2a.png"
          durationInFrames={60}
          scale={[1.1, 1.14]}
          posX={[0.4, -0.5]}
          posY={[0.2, -0.3]}
          focus={[54, 52]}
          handheld={0.55}
          grade={[warm(0.12, 0.14), {color: 'rgba(255,120,40,1)', blend: 'soft-light', from: 0.12, to: 0.14}]}
        />
      </Sequence>

      {/* ---------- SHOT 2b (6-8s): cleric enters SUV, convoy drives off ---------- */}
      <Sequence from={180} durationInFrames={60} layout="none">
        <Shot
          src="img/shot2b.png"
          durationInFrames={60}
          scale={[1.08, 1.16]}
          posX={[1.2, -2.2]}
          posY={[0, 0.4]}
          focus={[56, 56]}
          handheld={0.4}
          grade={[warm(0.11, 0.13), {color: 'rgba(255,140,60,1)', blend: 'soft-light', from: 0.1, to: 0.16}]}
        />
      </Sequence>

      {/* ---------- SHOT 3 (8-11s): empty street, boy kneels, cool blue ---------- */}
      <Sequence from={240} durationInFrames={90} layout="none">
        <Shot
          src="img/shot3.png"
          durationInFrames={90}
          scale={[1.14, 1.27]}
          posX={[0, 0]}
          posY={[0, 1.8]}
          focus={[50, 56]}
          grade={[
            {color: 'rgba(38,72,120,1)', blend: 'multiply', from: 0.16, to: 0.24},
            {color: 'rgba(120,165,225,1)', blend: 'soft-light', from: 0.1, to: 0.16},
            {color: 'rgba(24,48,92,1)', blend: 'overlay', from: 0.06, to: 0.12},
          ]}
        />
      </Sequence>

      {/* ---------- SHOT 4a (11-12.2s): the hand rests on his shoulder ---------- */}
      <Sequence from={330} durationInFrames={39} layout="none">
        <Shot
          src="img/shot4a.png"
          durationInFrames={39}
          scale={[1.08, 1.13]}
          posX={[0.4, -0.3]}
          posY={[0.2, -0.2]}
          focus={[45, 55]}
          fadeIn={2}
          fadeOut={4}
          glow={[0.06, 0.22]}
          grade={[warm(0.1, 0.18)]}
        />
      </Sequence>

      {/* ---------- SHOT 4b (12.1-14s): reveal of the glowing figure, slow tilt up ---------- */}
      <Sequence from={363} durationInFrames={57} layout="none">
        <Shot
          src="img/shot4b.png"
          durationInFrames={57}
          scale={[1.16, 1.24]}
          posX={[0, 0]}
          posY={[-4.5, 7]}
          focus={[52, 42]}
          fadeIn={6}
          fadeOut={5}
          glow={[0.16, 0.55]}
          grade={[warm(0.12, 0.22), {color: 'rgba(255,190,90,1)', blend: 'soft-light', from: 0.12, to: 0.24}]}
        />
      </Sequence>

      {/* ---------- SHOT 5 (13.9-15s): final shot — birds toward the light + Urdu title ---------- */}
      <Sequence from={418} durationInFrames={32} layout="none">
        <Shot
          src="img/shot5.png"
          durationInFrames={32}
          scale={[1.05, 1.13]}
          posX={[0, 0.3]}
          posY={[1.2, -0.8]}
          focus={[50, 34]}
          fadeIn={8}
          glow={[0.2, 0.34]}
          grade={[warm(0.12, 0.16), {color: 'rgba(255,190,90,1)', blend: 'soft-light', from: 0.16, to: 0.2}]}
        />
      </Sequence>

      {/* ---------- global look ---------- */}
      <Grain />
      <Vignette />
      <TitleCard />

      {/* fades */}
      <AbsoluteFill style={{backgroundColor: 'black', opacity: fadeFromBlack}} />
      <AbsoluteFill style={{backgroundColor: '#070503', opacity: fadeToBlack}} />

      {/* ---------- score ---------- */}
      <Audio src={staticFile('audio/score.wav')} />
    </AbsoluteFill>
  );
};
