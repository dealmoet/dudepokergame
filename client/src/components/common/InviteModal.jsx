import { useState } from 'react';
import { X, Copy, Check, Send } from 'lucide-react';
import { buildInviteLink, shareInviteLink } from '../../utils/telegram';

export default function InviteModal({ roomCode, tableName, botConfig, onClose }) {
  const [copied, setCopied] = useState(false);
  const link = buildInviteLink(roomCode, botConfig?.botUsername, botConfig?.appShortName);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-sm rounded-2xl bg-[#12161E] border border-white/[0.08] p-5 shadow-2xl">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-display text-base font-bold text-[#F3F5F8]">Пригласить друзей</h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-[10px] bg-[#181D27] border border-white/[0.08] text-[#8E97A6] hover:text-[#F3F5F8] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[#8E97A6] mb-3">
          Отправьте ссылку или код комнаты <span className="text-[#F3F5F8] font-medium">{tableName}</span> друзьям:
        </p>

        <div className="flex items-center justify-between px-4 py-3 rounded-[10px] bg-[#0B0E13] border border-white/[0.08] mb-3">
          <span className="text-xs text-[#8E97A6]">Код стола</span>
          <span className="text-lg font-mono font-bold tracking-widest text-[#E5B85B]">{roomCode}</span>
        </div>

        <div className="flex items-center gap-2 mb-4">
          <input
            type="text"
            readOnly
            value={link}
            className="flex-1 px-3 py-2 rounded-[10px] bg-[#181D27] border border-white/[0.08] text-xs text-[#8E97A6] truncate"
          />
          <button
            type="button"
            onClick={handleCopy}
            className="px-3 py-2 rounded-[10px] bg-[#181D27] border border-white/[0.08] text-[#F3F5F8] hover:border-white/20 flex items-center gap-1 text-xs font-medium"
          >
            {copied ? <Check className="w-4 h-4 text-[#34B36E]" /> : <Copy className="w-4 h-4" />}
          </button>
        </div>

        <button
          type="button"
          onClick={() => shareInviteLink(link, `Заходи за стол "${tableName}" (код: ${roomCode})!`)}
          className="w-full h-11 rounded-[14px] bg-[#4F8CFF] hover:bg-[#4F8CFF]/90 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
        >
          <Send className="w-4 h-4" /> Поделиться в Telegram
        </button>
      </div>
    </div>
  );
}
