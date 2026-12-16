export type Person = { id:string; name:string; origin:string; home:string; dates:string[] }
/** 일정을 받을 기간. 빈 문자열이면 그쪽은 제한 없음 */
export type DateRange = { from:string; to:string }
export const inRange = (d:string,r:DateRange) => (!r.from || d>=r.from) && (!r.to || d<=r.to)
export const clampDate = (d:string,r:DateRange) => r.from && d<r.from ? r.from : r.to && d>r.to ? r.to : d
export type Plan = { people:Person[]; selected:string; range:DateRange }
export type Ranked = { date:string; count:number }
export const asDate = (s:string) => new Date(s + 'T12:00:00')
export const keyOf = (d:Date) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
export const dateLabel = (s:string) => asDate(s).toLocaleDateString('ko-KR',{month:'long',day:'numeric',weekday:'short'})
export function rangeLabel({from,to}:DateRange) {
  const label = (s:string) => asDate(s).toLocaleDateString('ko-KR',{...(s.slice(0,4)===String(new Date().getFullYear())?{}:{year:'numeric'}),month:'long',day:'numeric'})
  return from && to ? (from===to ? label(from) : `${label(from)} ~ ${label(to)}`) : from ? `${label(from)}부터` : to ? `${label(to)}까지` : ''
}
export function ranks(people:Person[],range:DateRange={from:'',to:''}):Ranked[] {
  const counts:Record<string,number> = {}
  people.forEach(p => p.dates.filter(d => inRange(d,range)).forEach(d => counts[d]=(counts[d]||0)+1))
  return Object.entries(counts).map(([date,count])=>({date,count})).sort((a,b)=>b.count-a.count || a.date.localeCompare(b.date))
}
