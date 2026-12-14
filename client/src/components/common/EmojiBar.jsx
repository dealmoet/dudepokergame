import { Flame, Smile, ThumbsUp, Zap, Spade, Coins, ShieldAlert } from 'lucide-react';
import { TABLE_EMOJIS } from '@pokerbot/shared/constants.js';

export const REACTION_META = {
  '🔥': { label: 'Мощно', Icon: Flame },
  '😂': { label: 'Весело', Icon: Smile },
  '👏': { label: 'Браво', Icon: ThumbsUp },
  '😱': { label: 'Ого!', Icon: Zap },
  '🃏': { label: 'Хорош', Icon: Spade },
  '🤑': { label: 'Куш', Icon: Coins },
  '😤': { label: 'Жёстко', Icon: ShieldAlert },
};

export default function EmojiBar({ onSend, disabled = false }) {
  return (
    <div className="grid grid-cols-2 gap-1.5">
      {TABLE_EMOJIS.map((key) => {
        const meta = REACTION_META[key] || { label: key, Icon: Smile };
        const Icon = meta.Icon;
        return (
          <button
            key={key}
            type="button"
            disabled={disabled}
            onClick={() => onSend(key)}
            className="h-9 px-2.5 rounded-[10px] bg-[#181D27] border border-white/[0.08] hover:border-white/20 text-[#F3F5F8] text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-40"
          >
            <Icon className="w-3.5 h-3.5 text-[#E5B85B] shrink-0" />
            <span className="truncate">{meta.label}</span>
          </button>
        );
      })}
    </div>
  );
}
