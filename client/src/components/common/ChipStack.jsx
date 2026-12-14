import RollingNumber from './RollingNumber';

function MiniGoldChip({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="10.5" fill="#181D27" stroke="#E5B85B" strokeWidth="1.5" />
      <circle cx="12" cy="12" r="7.5" stroke="#E5B85B" strokeWidth="1.5" strokeDasharray="3 3" opacity="0.75" />
      <circle cx="12" cy="12" r="3" fill="#E5B85B" />
    </svg>
  );
}

export default function ChipStack({ amount, showLabel = true, variant = 'bet' }) {
  if (variant === 'pot') {
    return (
      <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#0B0E13]/75 border border-white/[0.08] select-none">
        <MiniGoldChip className="w-4 h-4" />
        <span className="text-[11px] font-medium uppercase tracking-wider text-[#8E97A6]">
          POT
        </span>
        <RollingNumber
          value={amount}
          className="text-sm font-semibold text-[#F3F5F8] tabular-nums"
        />
      </div>
    );
  }

  if (!amount || amount <= 0) return null;

  return (
    <div className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-0.5 rounded-full bg-[#0B0E13]/85 border border-white/[0.08] select-none pointer-events-none">
      <MiniGoldChip className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
      {showLabel && (
        <RollingNumber
          value={amount}
          compact={amount >= 10000}
          className="text-[11px] sm:text-xs font-semibold text-[#F3F5F8] tabular-nums"
        />
      )}
    </div>
  );
}
