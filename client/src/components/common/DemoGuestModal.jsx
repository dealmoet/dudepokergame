import { useState } from 'react';
import SuitIcon from './SuitIcon';

export default function DemoGuestModal({ defaultName = '', onConfirm }) {
  const [name, setName] = useState(defaultName);

  const submit = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    onConfirm(name.trim());
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0E13] p-4">
      <form
        onSubmit={submit}
        className="w-full max-w-sm rounded-2xl bg-[#12161E] border border-white/[0.08] p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-center gap-2 text-[#E5B85B] text-[11px] font-semibold uppercase tracking-[0.2em]">
          <SuitIcon suit="spades" className="w-3.5 h-3.5" /> DUDE POKER
        </div>
        <h2 className="font-display text-xl font-bold text-[#F3F5F8]">
          Как вас представить за столом?
        </h2>
        <p className="text-xs text-[#8E97A6] leading-relaxed">
          Вы открыли приложение вне Telegram. Введите никнейм — можно открыть несколько вкладок браузера и играть за одним столом.
        </p>
        <input
          type="text"
          maxLength={24}
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ваш никнейм"
          className="w-full px-3.5 py-2.5 rounded-[10px] bg-[#181D27] border border-white/[0.08] text-sm text-[#F3F5F8] placeholder:text-[#586170] focus:outline-none focus:border-white/25"
        />
        <button
          type="submit"
          disabled={!name.trim()}
          className="w-full h-11 rounded-[14px] bg-white text-[#0B0E13] font-semibold text-sm hover:bg-white/90 transition-colors disabled:opacity-40"
        >
          Получить 10 000 кредитов и войти
        </button>
      </form>
    </div>
  );
}
