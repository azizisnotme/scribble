/** Decorative, theme-coloured illustration of a manual typewriter. */
export function DeskArt() {
  return <svg viewBox="0 0 430 245" fill="none" aria-hidden="true" className="desk-art">
    <defs>
      <linearGradient id="case" x1="0" y1="0" x2=".1" y2="1">
        <stop stopColor="white" stopOpacity=".32"/>
        <stop offset=".5" stopColor="white" stopOpacity="0"/>
        <stop offset="1" stopColor="#0b1f51" stopOpacity=".24"/>
      </linearGradient>
      <linearGradient id="page" x1="0" y1="0" x2=".18" y2="1">
        <stop stopColor="#fffdf2"/><stop offset="1" stopColor="#d9e0f2"/>
      </linearGradient>
      <pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse">
        <circle cx="4" cy="4" r="1" fill="currentColor" opacity=".35"/>
      </pattern>
    </defs>
    <rect x="30" width="400" height="245" fill="url(#dots)"/>
    <circle cx="230" cy="131" r="112" fill="currentColor" fillOpacity=".10" stroke="currentColor" strokeOpacity=".32"/>
    <circle cx="230" cy="131" r="141" stroke="currentColor" strokeOpacity=".2" strokeDasharray="4 6"/>
    <ellipse cx="236" cy="221" rx="154" ry="11" fill="#060b23" opacity=".24"/>
    <g transform="rotate(-6 228 140)" stroke="#142443" strokeWidth="2.8" strokeLinejoin="round" strokeLinecap="round">
      <path d="M120 92h220v35H120z" fill="#243452"/>
      <path d="M92 102h272" strokeWidth="7"/>
      <rect x="85" y="89" width="18" height="27" rx="5" fill="#53637b"/>
      <rect x="352" y="89" width="18" height="27" rx="5" fill="#53637b"/>
      <path d="M145 113 138 26q-1-12-8-13h155q9 0 10 12l8 88" fill="url(#page)"/>
      <path d="M138 27h-20q0-14 12-14q7 2 8 14Z" fill="#9baec5"/>
      <path d="M161 40h68m-67 12h103m-102 12h93m-92 12h39" stroke="#6e80a0" strokeWidth="4"/>
      <path d="M211 72v9" stroke="#315ae4"/>
      <path d="M105 117v-40H76" strokeWidth="6"/>
      <path d="M105 117v-40H76" stroke="#99aed3" strokeWidth="2.5"/>
      <path d="M72 73h18v9H72z" fill="#ffab64"/>
      <path d="M135 93h187" strokeWidth="7"/>
      <path d="M135 92h187" stroke="#c3cfe1" strokeWidth="2.5"/>
      <rect x="119" y="205" width="27" height="15" rx="5" fill="#152341"/>
      <rect x="307" y="205" width="27" height="15" rx="5" fill="#152341"/>
      <path d="M116 121q2-12 13-12h194q11 0 13 12l15 69v14q0 10-12 10H114q-12 0-12-10v-14Z" fill="#273f75"/>
      <path d="M116 121q2-12 13-12h194q11 0 13 12l15 69q2 10-10 10H112q-12 0-10-10Z" fill="currentColor"/>
      <path d="M116 121q2-12 13-12h194q11 0 13 12l15 69q2 10-10 10H112q-12 0-10-10Z" fill="url(#case)"/>
      <path d="M119 130q3-13 10-13h194q9 0 11 13" stroke="white" strokeOpacity=".5"/>
      <path d="M157 109q12 29 69 29t69-29Z" fill="#18284b"/>
      {Array.from({length: 15}, (_, i) => <path key={i} transform={'rotate(' + (i - 7) * 7 + ' 226 81)'} d="M226 119v12" stroke="#91a5c2" strokeWidth="2"/>)}
      <path d="m212 103 14 22 14-22" stroke="#ffb56d" strokeWidth="5"/>
      <path d="M136 144h181l15 44H121Z" fill="#162749"/>
      {[0,1,2].map(row => Array.from({length:11-row}, (_, i) =>
        <rect key={i} x={138 + row*8 + i*16.4} y={146+row*13} width="12.5" height="9.5" rx="3.8" strokeWidth="1.2"
          fill={(row === 1 && i === 9) || (row === 2 && !i) ? '#ffad62' : '#f4f2e9'}/>))}
      <rect x="184" y="185" width="85" height="9" rx="3" fill="#fcf9ec" strokeWidth="1.8"/>
      <circle cx="316" cy="128" r="6" fill="#ffab64"/>
    </g>
    <g stroke="currentColor" strokeWidth="3" strokeLinecap="round">
      <path d="M356 30v30m-15-15h30M67 147v20m-10-10h20M384 161v12m-6-6h12"/>
      <path d="m113 53-13-12m30 2-5-15M103 70l-20-4"/>
    </g>
    <path d="m44 108 5 13 12 4-12 4-5 13-5-13-12-4 12-4Zm340-53 4 10 11 4-11 4-4 10-4-10-11-4 11-4Z" fill="#ffad62"/>
  </svg>
}
