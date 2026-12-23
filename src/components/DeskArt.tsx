import { memo, useId } from 'react'

// Key widths in quarter units keep the four rows aligned.
type Key = [label: string, width?: number, color?: 'accent' | 'grey']
const letters = (value: string): Key[] => [...value].map(letter => [letter])
const rows: Key[][] = [
  [['esc', 5, 'accent'], ...letters('QWERTYUIOP'), ['←', 7, 'grey']],
  [['tab', 6, 'grey'], ...letters('ASDFGHJKL;'), ['↵', 6, 'accent']],
  [['shift', 8, 'grey'], ...letters('ZXCVBNM,./'), ['↑', 4, 'grey']],
  [['ctrl', 5, 'grey'], ['alt', 5, 'grey'], ['', 22, 'accent'], ['fn', 4, 'grey'], ...letters('←↓→'), ['✳', 4, 'grey']],
]

export const DeskArt = memo(function DeskArt() {
  const id = useId()
  const paint = (name: string) => 'url(#' + id + name + ')'
  return <svg viewBox="0 0 440 224" fill="none" aria-hidden="true" className="desk-art">
    <defs>
      <linearGradient id={id+'rim'} x2="0.12" y2="1">
        <stop stopColor="#797a82"/><stop offset=".48" stopColor="#464850"/><stop offset="1" stopColor="#29292f"/>
      </linearGradient>
      <linearGradient id={id+'top'} x2=".15" y2="1">
        <stop stopColor="#fff"/><stop offset="1" stopColor="#e9e3d9"/>
      </linearGradient>
      <linearGradient id={id+'shine'} x2="0" y2="1">
        <stop stopColor="#fff" stopOpacity=".32"/><stop offset=".7" stopColor="#fff" stopOpacity="0"/>
      </linearGradient>
    </defs>
    <g strokeLinecap="round" strokeLinejoin="round">
      <path d="M132 84C95 48 155 19 178 46C190 63 145 73 146 44S190 7 220 18" stroke="#151519" strokeWidth="8"/>
      <path d="M132 82C95 46 155 17 178 44C190 61 145 71 146 42S190 5 220 16" stroke="#86868b" strokeWidth="3.6"/>
      <path d="M216 15l12 3" stroke="currentColor" strokeWidth="9"/>
      <path d="M233 18l6 1.5" stroke="#bcbac0" strokeWidth="6"/>
      <g stroke="currentColor" strokeWidth="4">
        <path d="M52 87l-19 -8M64 75l-10 -17M83 64l-1 -10M371 157l17 8M359 170l10 14"/>
        <path d="M388 43q1 17 16 18q-15 2-16 18q-2-16-16-18q14-1 16-18ZM52 145q1 10 11 11q-10 1-11 12q-1-11-11-12q10-1 11-11Z" fill="currentColor" strokeWidth="2"/>
      </g>
      <g transform="matrix(1 -.167 .32 .86 64 91)">
        <rect x="-8" y="11" width="304" height="118" rx="15" fill="#07070c" opacity=".25"/>
        <rect x="-10" y="4" width="306" height="116" rx="12" fill="#222229" stroke="#101013" strokeWidth="3"/>
        <rect x="-10" y="-9" width="306" height="118" rx="12" fill={paint('rim')} stroke="#19191f" strokeWidth="2.5"/>
        <rect x="-5" y="-4" width="296" height="104" rx="8" fill="#17171c" stroke="#949499" strokeWidth="1.4"/>
        <path d="M9 104h78" stroke="#858389" strokeWidth="1.6"/>
        {[257,268,279].map(x => <circle key={x} cx={x} cy="104" r="2" fill={x===257?'currentColor':'#95959a'}/>)}
        {rows.map((row, r) => {
          let x = 0
          return row.map(([label, units = 4, color], index) => {
            const width = units * 5.5 - 2
            const offset = x
            x += width + 2
            return <g key={index} className="desk-key" style={{ animationDelay: (r * 26 + index * 32) + 'ms' }} transform={'translate('+offset+' '+(r*24)+')'}>
              <rect width={width} height="22" rx="4" fill={color === 'grey' ? '#41414a' : color === 'accent' ? 'currentColor' : '#a8a298'} stroke="#151519"/>
              <rect width={width} height="22" rx="4" fill="#16141b" opacity=".22"/>
              <rect x=".5" y="-2" width={width-1} height="18" rx="4" fill={color === 'grey' ? '#646570' : color === 'accent' ? 'currentColor' : paint('top')} stroke="#fefafa" strokeOpacity=".5"/>
              <rect x=".5" y="-2" width={width-1} height="18" rx="4" fill={paint('shine')}/>
              <text x={width/2} y="10.5" textAnchor="middle" fontSize={label.length > 1 ? 8 : 10} fontWeight="750"
                fill={color === 'grey' ? 'white' : color === 'accent' ? 'hsl(var(--primary-foreground))' : '#393840'}>{label}</text>
            </g>
          })
        })}
      </g>
    </g>
  </svg>
})
