import { motion } from 'motion/react';

/**
 * A small decorative sticker. It fades in, drifts very slightly,
 * and leans a little when touched. Motion settings turn all of that off.
 */
export default function Sticker({ name, effect = 'float', className = '' }: {
  name: 'tree' | 'holly' | 'scarf' | 'reindeer' | 'friends' | 'peek' | 'elf' | 'bow' | 'decorating' | 'santa';
  effect?: 'float' | 'sway' | 'wiggle';
  className?: string;
}) {
  return (
    <motion.span
      aria-hidden
      className={`sticker ${className}`}
      initial={{ opacity: 0, scale: 0.8 }}
      whileInView={{ opacity: 0.92, scale: 1 }}
      viewport={{ once: true }}
      transition={{ duration: 0.6, ease: 'easeOut' }}
      whileHover={{ scale: 1.06, rotate: 3, opacity: 1 }}
      whileTap={{ scale: 0.95 }}
    >
      <img src={`/assets/stickers/${name}.png`} alt="" loading="lazy" className={`sticker-${effect}`} />
    </motion.span>
  );
}
