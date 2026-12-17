// The gift uses the approved animation in public/assets/gifts.
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';

export type Stage = 'IDLE' | 'SHAKING' | 'OPENING' | 'CAT_REVEAL' | 'NAME_REVEAL' | 'COMPLETED';

/** how long each stage lasts before moving on, in milliseconds */
const NEXT: Partial<Record<Stage, [Stage, number]>> = {
  // the first three add up to the length of the animation (9 frames of 220ms)
  SHAKING: ['OPENING', 660],
  OPENING: ['CAT_REVEAL', 440],
  CAT_REVEAL: ['NAME_REVEAL', 880],
  NAME_REVEAL: ['COMPLETED', 900],
};

export function useStages() {
  const [stage, setStage] = useState<Stage>('IDLE');
  useEffect(() => {
    const next = NEXT[stage];
    if (!next) return;
    const timer = setTimeout(() => setStage(next[0]), next[1]);
    return () => clearTimeout(timer);
  }, [stage]);
  return [stage, setStage] as const;
}

const GIFTS = '/assets/gifts';

/** Downloads the animation ahead of time. Each new object URL restarts it from frame one. */
function useAnimation(playing: boolean) {
  const [file, setFile] = useState<Blob>();
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    fetch(`${GIFTS}/gift-reveal-once.webp`).then((r) => (r.ok ? r.blob() : undefined)).then(setFile, () => {});
  }, []);
  useEffect(() => {
    if (!playing || !file) return;
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => { URL.revokeObjectURL(next); setUrl(undefined); };
  }, [playing, file]);
  // if the download has not finished, let the browser load it directly
  return url ?? `${GIFTS}/gift-reveal-once.webp`;
}

export function GiftScene({ stage }: { stage: Stage }) {
  const idle = stage === 'IDLE';
  const done = stage === 'COMPLETED';
  const animation = useAnimation(!idle && !done);
  return (
    <motion.div
      className="mx-auto w-64"
      animate={idle ? { rotate: [0, -3, 3, -2, 0] } : { rotate: 0 }}
      transition={idle ? { duration: 0.9, repeat: Infinity, repeatDelay: 1.4 } : { duration: 0 }}
      aria-hidden
    >
      <img
        src={idle ? `${GIFTS}/gift-closed.png` : done ? `${GIFTS}/gift-reveal-still.png` : animation}
        alt=""
        width={439}
        height={390}
        className="h-auto w-full"
      />
    </motion.div>
  );
}

export const Snow = () => (
  <div className="snow" aria-hidden>
    {Array.from({ length: 18 }, (_, i) => (
      <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDuration: `${9 + (i % 7)}s`, animationDelay: `-${(i * 1.7) % 11}s` }} />
    ))}
  </div>
);
