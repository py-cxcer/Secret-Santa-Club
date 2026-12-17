import { motion, useReducedMotion } from 'motion/react';
import { GiftScene, useStages } from './art';

const STARS = [
  { left: '4%', top: '22%', delay: '0s' },
  { left: '14%', top: '2%', delay: '0.9s' },
  { left: '90%', top: '48%', delay: '0.4s' },
  { left: '6%', top: '66%', delay: '1.5s' },
];

/** A pretend reveal for visitors. Nothing here touches the server. */
export default function SamplePresent() {
  const [stage, setStage] = useStages();
  const reduced = useReducedMotion();
  const named = stage === 'NAME_REVEAL' || stage === 'COMPLETED';

  return (
    <div className="text-center">
      {stage === 'IDLE' ? (
        // looks like a present, but is a real button for keyboards and screen readers
        <button type="button" className="present w-64" aria-label="Open the sample present" onClick={() => setStage(reduced ? 'COMPLETED' : 'SHAKING')}>
          {STARS.map((s) => (
            <img key={s.delay} src="/assets/decorations/christmas-star.svg" alt="" className="twinkle" style={{ left: s.left, top: s.top, animationDelay: s.delay }} />
          ))}
          <GiftScene stage={stage} />
        </button>
      ) : (
        <GiftScene stage={stage} />
      )}
      <div aria-live="polite" className="flex min-h-24 flex-col items-center justify-start gap-2">
        {stage === 'IDLE' && (
          <p aria-hidden className="nudge hand -mt-2 ml-28 flex items-start gap-1">
            <svg viewBox="0 0 48 40" className="w-11 text-gold" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M44 34C24 36 10 26 9 5" />
              <path d="M3 13 9 4l8 7" />
            </svg>
            <span className="mt-5 -rotate-6 leading-none">psst… open me!</span>
          </p>
        )}
        {named && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
            <p className="hand">You’re the Secret Santa for…</p>
            <p className="font-display text-4xl font-bold text-forest">Gabi</p>
            <p className="text-sm text-ink/60">Just a sample. Yours stays secret.</p>
          </motion.div>
        )}
        {stage === 'COMPLETED' && (
          <button type="button" className="hand touch cursor-pointer underline decoration-gold decoration-wavy underline-offset-4" onClick={() => setStage('IDLE')}>
            wrap it up again ↺
          </button>
        )}
      </div>
    </div>
  );
}
