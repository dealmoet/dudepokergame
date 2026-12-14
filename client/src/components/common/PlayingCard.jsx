import { motion } from 'framer-motion';
import { rankToLabel, isRedSuit } from '@pokerbot/shared/cards.js';
import SuitIcon from './SuitIcon';

const SIZES = {
  xxs: { box: 'w-[26px] h-[36px] rounded-[5px]', rank: 'text-[10px]', mini: 'w-2 h-2', center: 'w-3 h-3' },
  xs: { box: 'w-[34px] h-[48px] rounded-[7px]', rank: 'text-[12px]', mini: 'w-2.5 h-2.5', center: 'w-4 h-4' },
  board: { box: 'w-[40px] h-[56px] rounded-[8px]', rank: 'text-[14px]', mini: 'w-2.5 h-2.5', center: 'w-4 h-4' },
  sm: { box: 'w-[46px] h-[64px] rounded-[9px]', rank: 'text-[15px]', mini: 'w-3 h-3', center: 'w-5 h-5' },
  md: { box: 'w-[58px] h-[82px] rounded-[10px]', rank: 'text-[19px]', mini: 'w-3.5 h-3.5', center: 'w-6 h-6' },
  lg: { box: 'w-[66px] h-[94px] rounded-[11px]', rank: 'text-[22px]', mini: 'w-4 h-4', center: 'w-7 h-7' },
};

/**
 * highlightMode: 'none' | 'active' | 'winner' | 'dimmed'
 */
export default function PlayingCard({
  card,
  size = 'md',
  highlightMode = 'none',
  flipDelay = 0,
  rotateDeg = 0,
  className = '',
}) {
  const s = SIZES[size] || SIZES.md;

  if (!card || card.hidden) {
    return (
      <motion.div
        initial={{ opacity: 0, rotate: rotateDeg }}
        animate={{ opacity: 1, rotate: rotateDeg }}
        transition={{ duration: 0.35, delay: flipDelay }}
        className={`${s.box} relative select-none bg-[#1B2330] border border-white/[0.12] shadow-[0_6px_16px_rgba(0,0,0,0.45)] flex items-center justify-center overflow-hidden ${className}`}
      >
        <div className="absolute inset-1 rounded-[5px] border border-white/[0.07]" />
        <SuitIcon suit="spades" className="w-3.5 h-3.5 text-white/20" />
      </motion.div>
    );
  }

  const label = rankToLabel(card.rank);
  const red = isRedSuit(card.suit);
  const colorCls = red ? 'text-[#DC2626]' : 'text-[#111827]';

  let ringCls = 'border-black/10 shadow-[0_8px_20px_rgba(0,0,0,0.45)]';
  let liftY = 0;
  let opacityVal = 1;

  if (highlightMode === 'winner') {
    ringCls = 'border-[#E5B85B] ring-2 ring-[#E5B85B] shadow-[0_10px_24px_rgba(0,0,0,0.65)]';
    liftY = -6;
  } else if (highlightMode === 'active') {
    ringCls = 'border-[#4F8CFF] ring-2 ring-[#4F8CFF]/80 shadow-[0_8px_20px_rgba(0,0,0,0.55)]';
    liftY = -3;
  } else if (highlightMode === 'dimmed') {
    opacityVal = 0.38;
  }

  return (
    <motion.div
      initial={{ rotateY: 90, opacity: 0, rotate: rotateDeg }}
      animate={{ rotateY: 0, opacity: opacityVal, y: liftY, rotate: rotateDeg }}
      transition={{ duration: 0.45, delay: flipDelay, ease: [0.22, 1, 0.36, 1] }}
      className={`${s.box} relative select-none bg-white border ${ringCls} overflow-hidden ${colorCls} ${className}`}
    >
      <div className="absolute top-1 left-1.5 flex flex-col items-center leading-none">
        <span className={`${s.rank} font-bold tracking-tight`}>{label}</span>
        <SuitIcon suit={card.suit} className={`${s.mini} mt-0.5`} />
      </div>

      <div className="absolute bottom-1.5 right-1.5 flex items-center justify-center opacity-90">
        <SuitIcon suit={card.suit} className={s.center} />
      </div>
    </motion.div>
  );
}
