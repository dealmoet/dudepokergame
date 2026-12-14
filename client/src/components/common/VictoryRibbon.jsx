import { motion, AnimatePresence } from 'framer-motion';
import { Trophy } from 'lucide-react';
import { formatCredits } from '../../utils/format';

export default function VictoryRibbon({
  visible,
  title,
  subtitle,
  winnerName,
  amount,
}) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 8, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -6, scale: 0.96 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="px-4 py-2 rounded-xl bg-[#12161E]/95 border border-[#E5B85B]/45 shadow-[0_12px_30px_rgba(0,0,0,0.65)] text-center max-w-[300px] z-30 pointer-events-none"
        >
          <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-[#F3F5F8]">
            <Trophy className="w-3.5 h-3.5 text-[#E5B85B] shrink-0" />
            <span className="truncate">{winnerName}</span>
            {amount > 0 && (
              <span className="text-[#34B36E] font-semibold tabular-nums">
                +{formatCredits(amount)}
              </span>
            )}
          </div>

          <div className="text-xs font-semibold text-[#E5B85B] mt-0.5">{title}</div>
          {subtitle && subtitle !== title && (
            <div className="text-[11px] text-[#8E97A6]">{subtitle}</div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
