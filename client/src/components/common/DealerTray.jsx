export default function DealerTray({ compact = false }) {
  return (
    <div
      className={`pointer-events-none select-none flex flex-col items-center ${
        compact ? 'scale-90' : 'scale-100'
      }`}
    >
      {/* Stylized Vegas Dealer Mascot */}
      <div className="relative flex items-end justify-center">
        <svg
          width="74"
          height="66"
          viewBox="0 0 74 66"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="drop-shadow-[0_6px_12px_rgba(0,0,0,0.65)]"
        >
          {/* Shoulders / Tuxedo */}
          <path d="M12 64C12 52 22 46 37 46C52 46 62 52 62 64H12Z" fill="#0F172A" stroke="#FBBF24" strokeWidth="1.5" />
          {/* White Shirt V */}
          <path d="M29 46L37 59L45 46H29Z" fill="#F8FAFC" />
          {/* Red Bowtie */}
          <path d="M31 48L37 51L31 54V48Z" fill="#E11D48" />
          <path d="M43 48L37 51L43 54V48Z" fill="#E11D48" />
          <circle cx="37" cy="51" r="2" fill="#FB7185" />
          {/* Head */}
          <circle cx="37" cy="33" r="14" fill="#FDE6D2" stroke="#E2B49A" strokeWidth="1.5" />
          {/* Eyes */}
          <circle cx="32" cy="31" r="1.8" fill="#1E293B" />
          <circle cx="42" cy="31" r="1.8" fill="#1E293B" />
          {/* Friendly Mustache */}
          <path
            d="M27 37C30 35 34 35 37 37C40 35 44 35 47 37C45 40 41 40 37 38.5C33 40 29 40 27 37Z"
            fill="#F8FAFC"
            stroke="#CBD5E1"
            strokeWidth="0.8"
          />
          {/* Top Hat Brim */}
          <ellipse cx="37" cy="21" rx="20" ry="4" fill="#111827" stroke="#FBBF24" strokeWidth="1.2" />
          {/* Top Hat Crown */}
          <path d="M24 20L26 5C26 3.5 28 3 37 3C46 3 48 3.5 48 5L50 20H24Z" fill="#1E293B" stroke="#475569" strokeWidth="1" />
          {/* Gold Hat Band */}
          <rect x="24.5" y="16" width="25" height="3.5" rx="1" fill="#F59E0B" />
        </svg>

        {/* Mini Deck beside Dealer */}
        <div className="absolute -right-7 bottom-1 w-6 h-8 rounded-[4px] bg-gradient-to-br from-sky-500 to-blue-800 border border-white/80 shadow-md flex items-center justify-center rotate-6">
          <span className="text-[10px] font-black text-white">♠</span>
        </div>
      </div>
    </div>
  );
}
