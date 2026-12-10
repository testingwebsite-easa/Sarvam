export function KolamChakraMotif({ className = '' }) {
  return (
    <svg
      viewBox="0 0 320 320"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id="kolamGrad" x1="0" y1="0" x2="320" y2="320" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#D7FF3F" />
          <stop offset="50%" stopColor="#FF287B" />
          <stop offset="100%" stopColor="#7938FF" />
        </linearGradient>
      </defs>
      <circle cx="160" cy="160" r="144" stroke="url(#kolamGrad)" strokeWidth="1" strokeDasharray="6 8" opacity="0.55" />
      <circle cx="160" cy="160" r="112" stroke="#FFF4E4" strokeWidth="1" opacity="0.22" />
      <polygon
        points="160,22 258,258 22,102 298,102 62,258"
        stroke="#FF641E"
        strokeWidth="1.2"
        opacity="0.45"
      />
      <rect
        x="72"
        y="72"
        width="176"
        height="176"
        stroke="#D7FF3F"
        strokeWidth="1"
        opacity="0.4"
        transform="rotate(45 160 160)"
      />
      <rect
        x="86"
        y="86"
        width="148"
        height="148"
        stroke="#FF287B"
        strokeWidth="1.2"
        opacity="0.5"
      />
      <circle cx="160" cy="160" r="24" stroke="#FFF4E4" strokeWidth="1.5" opacity="0.65" />
      <circle cx="160" cy="160" r="6" fill="#D7FF3F" />
    </svg>
  );
}

export function VeenaInstrumentMotif({ className = '' }) {
  return (
    <svg viewBox="0 0 220 260" fill="none" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id="veenaGrad" x1="20" y1="20" x2="200" y2="240" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF641E" />
          <stop offset="55%" stopColor="#FF287B" />
          <stop offset="100%" stopColor="#7938FF" />
        </linearGradient>
      </defs>
      {/* Abstract Indian Veena / Sitar silhouette + acoustic waves */}
      <circle cx="110" cy="186" r="56" fill="url(#veenaGrad)" fillOpacity="0.16" stroke="url(#veenaGrad)" strokeWidth="2" />
      <circle cx="110" cy="186" r="32" stroke="#D7FF3F" strokeWidth="1.5" strokeDasharray="4 4" />
      <circle cx="110" cy="186" r="10" fill="#FFF4E4" />
      <path d="M104 134 L104 34 C104 20 120 14 130 22 C138 28 134 44 124 46 L116 48 L116 134 Z" fill="url(#veenaGrad)" fillOpacity="0.85" />
      <circle cx="72" cy="70" r="22" stroke="#FF641E" strokeWidth="2" fill="#09090F" />
      <line x1="108" y1="48" x2="108" y2="220" stroke="#FFF4E4" strokeWidth="0.9" opacity="0.7" />
      <line x1="112" y1="48" x2="112" y2="220" stroke="#D7FF3F" strokeWidth="0.9" opacity="0.8" />
      {/* Sound resonance arcs */}
      <path d="M40 165 C28 182, 28 204, 42 220" stroke="#D7FF3F" strokeWidth="1.8" strokeLinecap="round" opacity="0.75" />
      <path d="M180 165 C192 182, 192 204, 178 220" stroke="#FF287B" strokeWidth="1.8" strokeLinecap="round" opacity="0.75" />
    </svg>
  );
}

export function DanceMudraMotif({ className = '' }) {
  return (
    <svg viewBox="0 0 220 260" fill="none" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id="danceRibbon" x1="0" y1="0" x2="220" y2="260" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#D7FF3F" />
          <stop offset="50%" stopColor="#FF287B" />
          <stop offset="100%" stopColor="#7938FF" />
        </linearGradient>
      </defs>
      {/* Dynamic expressive dancer & flowing ribbon gesture */}
      <path
        d="M32 214 C74 176, 56 122, 114 96 C158 76, 178 106, 152 140 C128 170, 172 206, 198 184"
        stroke="url(#danceRibbon)"
        strokeWidth="4"
        strokeLinecap="round"
        opacity="0.9"
      />
      <circle cx="116" cy="48" r="14" fill="#FFF4E4" />
      <path
        d="M112 68 C100 94, 96 122, 116 146 L146 212 M108 144 L70 202 M112 86 L62 66 M118 86 L168 58"
        stroke="#FFF4E4"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="62" cy="66" r="5" fill="#D7FF3F" />
      <circle cx="168" cy="58" r="5" fill="#FF287B" />
      <circle cx="146" cy="212" r="5" fill="#FF641E" />
    </svg>
  );
}

export function PercussionVinylMotif({ className = '' }) {
  return (
    <svg viewBox="0 0 200 200" fill="none" aria-hidden="true" className={className}>
      <circle cx="100" cy="100" r="88" fill="#11111B" stroke="#7938FF" strokeWidth="2" />
      <circle cx="100" cy="100" r="70" stroke="#FFF4E4" strokeWidth="0.8" strokeDasharray="12 6" opacity="0.35" />
      <circle cx="100" cy="100" r="54" stroke="#FF287B" strokeWidth="1.2" opacity="0.65" />
      <circle cx="100" cy="100" r="38" stroke="#D7FF3F" strokeWidth="1.5" opacity="0.8" />
      <circle cx="100" cy="100" r="22" fill="#FF641E" />
      <circle cx="100" cy="100" r="6" fill="#09090F" />
    </svg>
  );
}
