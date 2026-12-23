/** A spiral notebook and pencil, tinted by the selected accent. */
export function NotebookArt() {
  return <svg viewBox="0 0 420 232" className="desk-art" aria-hidden="true" fill="none" strokeLinejoin="round" strokeLinecap="round">
    <g transform="translate(100 28) rotate(-12 104 90)">
      <rect x="2" y="10" width="202" height="176" rx="13" fill="#080913" opacity=".18"/>
      <rect width="200" height="178" rx="13" fill="currentColor" stroke="#282830" strokeWidth="3"/>
      <rect x="8" y="6" width="182" height="164" rx="9" fill="#ded4c5" stroke="#474452" strokeWidth="2"/>
      <rect x="8" y="4" width="182" height="160" rx="9" fill="#fff9ed" stroke="#474452" strokeWidth="2"/>
      <path d="M39 5v158" stroke="#fcab97" strokeWidth="1.6"/>
      {Array.from({length:7},(_,i)=><g key={i} transform={'translate(0 '+(23+i*20)+')'}>
        <path d="M24 0h154" stroke="#d0d8ea" strokeWidth="1.4"/>
        <circle cx="18" r="4.6" fill="#252635"/>
        <path d="M16 0C10-7-13-7-7 4" stroke="#252635" strokeWidth="5.5"/>
        <path d="M16 -1C10-8-13-8-7 3" stroke="#a6a3ad" strokeWidth="2.2"/>
      </g>)}
      <g stroke="#504d55" strokeWidth="3.4">
        <path d="M55 58h81M55 78h102M55 98h65" />
        <path d="M60 132q29-29 20-12t14 2q-8 15 20 3t20 1" stroke="currentColor" strokeWidth="4.5"/>
      </g>
      <path d="M56 36h48" stroke="currentColor" strokeWidth="8"/>
      <path d="M146 1h22v38l-11-8-11 8Z" fill="currentColor" stroke="#34303a" strokeWidth="2"/>
    </g>
    <g transform="translate(339 19) rotate(31)" stroke="#242430" strokeWidth="2.5">
      <rect x="4" y="4" width="26" height="150" rx="7" stroke="none" fill="#0b0c14" opacity=".2"/>
      <path d="M-1 10q0-9 10-9h8q9 0 9 9v141l-14 30-13-30Z" fill="#f2d6af"/>
      <path d="M-1 10q0-9 10-9h8q9 0 9 9v13H-1Z" fill="#f49787"/>
      <path d="M-1 31h27v120l-8-5-6 5-6-5-7 5Z" fill="currentColor"/>
      <path d="M5 34v110" stroke="white" strokeOpacity=".65" strokeWidth="4"/>
      <path d="M20 34v110" strokeWidth="6" strokeOpacity=".16"/>
      <path d="M-2 19h29v14H-2Z" fill="#9396a6"/>
      <path d="M7 170h10l-5 11Z" fill="#242430"/>
    </g>
    <g stroke="currentColor" strokeWidth="4">
      <path d="M56 82l-24 -5m30 -10-15 -18m31 9-4 -18M343 159l20 8m-30 9 14 16"/>
      <path fill="currentColor" d="M62 136q1 18 17 20q-16 1-17 19q-2-18-18-19q16-2 18-20ZM376 82q1 11 11 12q-10 1-11 12q-1-11-11-12q10-1 11-12Z"/>
    </g>
  </svg>
}
