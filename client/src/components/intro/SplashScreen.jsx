import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import SuitIcon from '../common/SuitIcon';

const PHRASES = ['ТАСУЕМ КОЛОДУ', 'ПОДБИРАЕМ СТОЛ', 'ДОБРО ПОЖАЛОВАТЬ'];

export default function SplashScreen({ onComplete }) {
  const [stage, setStage] = useState('idle'); // idle | loading
  const [phraseIdx, setPhraseIdx] = useState(0);
  const [parallax, setParallax] = useState({ x: 0, y: 0 });
  const [isTouch, setIsTouch] = useState(false);

  useEffect(() => {
    setIsTouch(window.matchMedia('(pointer: coarse)').matches);
  }, []);

  useEffect(() => {
    if (stage !== 'idle') return;

    const trigger = () => setStage('loading');
    window.addEventListener('keydown', trigger, { once: true });
    window.addEventListener('pointerdown', trigger, { once: true });
    return () => {
      window.removeEventListener('keydown', trigger);
      window.removeEventListener('pointerdown', trigger);
    };
  }, [stage]);

  useEffect(() => {
    if (stage !== 'loading') return;

    const t1 = setTimeout(() => setPhraseIdx(1), 520);
    const t2 = setTimeout(() => setPhraseIdx(2), 1080);
    const tDone = setTimeout(() => {
      try {
        sessionStorage.setItem('dude_poker_intro_seen', '1');
      } catch {}
      onComplete();
    }, 1650);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(tDone);
    };
  }, [stage, onComplete]);

  const handleMouseMove = (e) => {
    if (isTouch || stage !== 'idle') return;
    const nx = (e.clientX / window.innerWidth - 0.5) * 16;
    const ny = (e.clientY / window.innerHeight - 0.5) * 12;
    setParallax({ x: nx, y: ny });
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      className="fixed inset-0 z-50 h-[100dvh] w-full bg-[#0B0E13] text-[#F3F5F8] overflow-hidden select-none flex flex-col justify-between p-6 sm:p-10 cursor-pointer"
    >
      {/* Subtle obsidian vignette */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(229, 184, 91, 0.05) 0%, rgba(11, 14, 19, 0.96) 65%)',
        }}
      />

      {/* Top-Left Brand Mark */}
      <div className="relative z-10 flex items-center gap-2.5">
        <div className="w-7 h-7 rounded-lg bg-[#12161E] border border-white/[0.08] flex items-center justify-center">
          <SuitIcon suit="spades" className="w-3.5 h-3.5 text-[#E5B85B]" />
        </div>
        <span className="font-display text-sm font-bold tracking-[0.14em] text-[#F3F5F8]">
          DUDE POKER
        </span>
      </div>

      {/* Main Stage Content */}
      <div className="relative z-10 flex-1 flex items-center justify-center">
        <AnimatePresence mode="wait">
          {stage === 'idle' ? (
            <motion.div
              key="idle"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="relative flex flex-col items-center text-center"
            >
              {/* Eyebrow + Hero Typography */}
              <div className="text-[10px] sm:text-xs font-medium uppercase tracking-[0.25em] text-[#8E97A6] mb-3">
                POKER · BLACKJACK · FRIENDS
              </div>
              <h1 className="font-display text-5xl sm:text-7xl md:text-8xl font-extrabold tracking-tight text-[#F3F5F8] leading-none">
                DUDE POKER
              </h1>

              {/* Levitating Cards + Muted Gold Chip Overlay */}
              <motion.div
                animate={{ x: parallax.x, y: parallax.y }}
                transition={{ type: 'spring', stiffness: 90, damping: 18 }}
                className="relative mt-8 sm:mt-10 w-[260px] h-[160px] flex items-center justify-center pointer-events-none"
              >
                {/* Left Card: Ace of Spades */}
                <motion.div
                  animate={{ y: [-4, 5, -4], rotate: [-12, -10, -12] }}
                  transition={{ duration: 4.6, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute left-6 w-[88px] h-[124px] rounded-xl bg-white border border-black/10 shadow-[0_20px_40px_rgba(0,0,0,0.65)] p-2.5 text-[#111827]"
                >
                  <div className="flex flex-col items-center self-start w-fit leading-none">
                    <span className="text-xl font-bold">A</span>
                    <SuitIcon suit="spades" className="w-3.5 h-3.5 mt-0.5" />
                  </div>
                  <SuitIcon
                    suit="spades"
                    className="w-8 h-8 absolute bottom-3 right-3 text-[#111827]"
                  />
                </motion.div>

                {/* Right Card: King of Hearts */}
                <motion.div
                  animate={{ y: [5, -4, 5], rotate: [10, 12, 10] }}
                  transition={{ duration: 5.1, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute right-6 w-[88px] h-[124px] rounded-xl bg-white border border-black/10 shadow-[0_24px_44px_rgba(0,0,0,0.7)] p-2.5 text-[#DC2626]"
                >
                  <div className="flex flex-col items-center self-start w-fit leading-none">
                    <span className="text-xl font-bold">K</span>
                    <SuitIcon suit="hearts" className="w-3.5 h-3.5 mt-0.5" />
                  </div>
                  <SuitIcon
                    suit="hearts"
                    className="w-8 h-8 absolute bottom-3 right-3 text-[#DC2626]"
                  />
                </motion.div>

                {/* Dark-Gold Poker Chip */}
                <motion.div
                  animate={{ y: [-3, 4, -3], rotate: [0, 8, 0] }}
                  transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
                  className="relative z-10 mt-14"
                >
                  <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
                    <circle cx="32" cy="32" r="30" fill="#141821" stroke="#E5B85B" strokeWidth="2.5" />
                    <circle
                      cx="32"
                      cy="32"
                      r="24"
                      stroke="#E5B85B"
                      strokeWidth="3.5"
                      strokeDasharray="6 6"
                      opacity="0.85"
                    />
                    <circle cx="32" cy="32" r="16" fill="#1B212D" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
                    <path
                      d="M32 23C29.7 26.2 26 28.8 26 32.1C26 34.1 27.6 35.6 29.5 35.6C30.4 35.6 31.2 35.2 31.7 34.6C31.6 35.8 31.2 36.6 30.5 37.3H33.5C32.8 36.6 32.4 35.8 32.3 34.6C32.8 35.2 33.6 35.6 34.5 35.6C36.4 35.6 38 34.1 38 32.1C38 28.8 34.3 26.2 32 23Z"
                      fill="#E5B85B"
                    />
                  </svg>
                </motion.div>
              </motion.div>
            </motion.div>
          ) : (
            <motion.div
              key="loading"
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.35 }}
              className="flex flex-col items-center gap-8"
            >
              {/* Concentric Minimalist Preloader Rings */}
              <div className="relative w-44 h-44 flex items-center justify-center">
                <svg className="absolute inset-0 w-full h-full" viewBox="0 0 180 180" fill="none">
                  <circle cx="90" cy="90" r="76" stroke="#232A36" strokeWidth="1" />
                  <circle cx="90" cy="90" r="54" stroke="#232A36" strokeWidth="1" />
                </svg>

                {/* Rotating Gold Arc */}
                <motion.svg
                  animate={{ rotate: 360 }}
                  transition={{ duration: 1.8, repeat: Infinity, ease: 'linear' }}
                  className="absolute inset-0 w-full h-full"
                  viewBox="0 0 180 180"
                  fill="none"
                >
                  <circle
                    cx="90"
                    cy="90"
                    r="76"
                    stroke="#E5B85B"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeDasharray="110 370"
                  />
                </motion.svg>

                {/* Counter-rotating Inner Gold Arc */}
                <motion.svg
                  animate={{ rotate: -360 }}
                  transition={{ duration: 2.4, repeat: Infinity, ease: 'linear' }}
                  className="absolute inset-0 w-full h-full"
                  viewBox="0 0 180 180"
                  fill="none"
                >
                  <circle
                    cx="90"
                    cy="90"
                    r="54"
                    stroke="#E5B85B"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeDasharray="70 270"
                    opacity="0.7"
                  />
                </motion.svg>

                {/* Orbiting Mini Cards & Chip */}
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ duration: 2.2, repeat: Infinity, ease: 'linear' }}
                  className="absolute inset-0"
                >
                  <div className="absolute top-1.5 left-1/2 -translate-x-1/2 w-5 h-7 rounded-[4px] bg-white border border-black/15 shadow" />
                  <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-[#141821] border-2 border-[#E5B85B]" />
                </motion.div>

                {/* Center Subtle Spade */}
                <SuitIcon suit="spades" className="w-6 h-6 text-[#E5B85B]/75" />
              </div>

              {/* Crossfading Status Phrase */}
              <div className="h-5 flex items-center justify-center">
                <AnimatePresence mode="wait">
                  <motion.span
                    key={phraseIdx}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.25 }}
                    className="text-[11px] font-semibold uppercase tracking-[0.25em] text-[#8E97A6]"
                  >
                    {PHRASES[phraseIdx]}
                  </motion.span>
                </AnimatePresence>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom Breathing Prompt */}
      <div className="relative z-10 h-8 flex items-center justify-center">
        {stage === 'idle' && (
          <span className="text-xs font-medium tracking-[0.12em] text-[#8E97A6] animate-breathe">
            {isTouch ? 'Нажмите в любое место' : 'Нажмите любую кнопку'}
          </span>
        )}
      </div>
    </div>
  );
}
