import type {CSSProperties} from 'react'
const paths = {
 calendar:'M4 7h16v14H4z M4 10h16 M8 3v5m8-5v5', users:'M15 20v-2a5 5 0 0 0-10 0v2 M10 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6 M16 4a3 3 0 0 1 0 6m1 4a4 4 0 0 1 3 4v2',
 chart:'M4 4v16h17 M8 16v-5m5 5V6m5 10v-7', pin:'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0z M14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0',
 cloud:'M7 17H6a4 4 0 0 1-1-8 7 7 0 0 1 13-1 4.5 4.5 0 0 1 0 9h-1 M9 15l2 2 4-5', left:'m14 6-6 6 6 6', right:'m10 6 6 6-6 6',check:'m5 12 4.5 4.5L19 7',plus:'M12 5v14M5 12h14',arrow:'M4 12h15m-6-6 6 6-6 6', info:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 11v5m0-9v.4',
 trophy:'M7 3h10v6a5 5 0 0 1-10 0z M7 5H3v2a4 4 0 0 0 5 4m9-6h4v2a4 4 0 0 1-5 4m-4 3v5m-4 2h8',close:'m6 6 12 12M6 18 18 6',edit:'m5 15 10-10 4 4L9 19l-5 1z',route:'M5 6h11l-3-3m6 15H8l3 3',grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',chev:'m8 10 4 4 4-4',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 6v6l4 2'
}
export default function Icon({name,size=18,style}:{name:keyof typeof paths;size?:number;style?:CSSProperties}) {
 return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={style}><path d={paths[name]}/></svg>
}
