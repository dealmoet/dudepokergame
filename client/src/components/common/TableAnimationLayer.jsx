import { motion, AnimatePresence } from 'framer-motion';
import ChipStack from './ChipStack';
import { formatCompact } from '../../utils/format';

export default function TableAnimationLayer({ animations = [] }) {
  return (
    <div className="absolute inset-0 pointer-events-none z-30 overflow-hidden">
      <AnimatePresence>
        {animations.map((anim) => {
          if (anim.type === 'card_deal') {
            return (
              <motion.div
                key={anim.id}
                initial={{
                  left: `${anim.from.x}%`,
                  top: `${anim.from.y}%`,
                  scale: 0.55,
                  opacity: 0.9,
                  rotate: -12,
                }}
                animate={{
                  left: `${anim.to.x}%`,
                  top: `${anim.to.y}%`,
                  scale: 0.9,
                  opacity: 0,
                  rotate: 4,
                }}
                exit={{ opacity: 0 }}
                transition={{
                  duration: 0.55,
                  delay: anim.delay || 0,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 w-8 h-11 rounded-[6px] border border-white/[0.14] bg-[#1B2330] shadow-lg"
              />
            );
          }

          if (anim.type === 'card_fold') {
            return (
              <motion.div
                key={anim.id}
                initial={{
                  left: `${anim.from.x}%`,
                  top: `${anim.from.y}%`,
                  scale: 0.9,
                  opacity: 0.85,
                  rotate: 0,
                }}
                animate={{
                  left: `${anim.to.x}%`,
                  top: `${anim.to.y}%`,
                  scale: 0.45,
                  opacity: 0,
                  rotate: 18,
                }}
                transition={{ duration: 0.58, ease: 'easeIn' }}
                className="absolute -translate-x-1/2 -translate-y-1/2 w-8 h-11 rounded-[6px] border border-white/[0.1] bg-[#1B2330]"
              />
            );
          }

          if (anim.type === 'chip') {
            return (
              <motion.div
                key={anim.id}
                initial={{
                  left: `${anim.from.x}%`,
                  top: `${anim.from.y}%`,
                  scale: 0.9,
                  opacity: 1,
                }}
                animate={{
                  left: `${anim.to.x}%`,
                  top: `${anim.to.y}%`,
                  scale: [1, 1.08, 0.95],
                  opacity: [1, 1, 0],
                }}
                transition={{
                  duration: 0.78,
                  delay: anim.delay || 0,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
              >
                <ChipStack amount={anim.amount || 100} showLabel={false} />
                {anim.labelDelta && (
                  <span className="mt-1 px-2 py-0.5 rounded-full bg-[#12161E] border border-[#34B36E]/50 text-[#34B36E] text-[11px] font-semibold tabular-nums shadow">
                    +{formatCompact(anim.labelDelta)}
                  </span>
                )}
              </motion.div>
            );
          }

          return null;
        })}
      </AnimatePresence>
    </div>
  );
}
