export type Person = { id:string; name:string; origin:string; home:string; dates:string[] }
export type Plan = { people:Person[]; selected:string }
export type Ranked = { date:string; count:number }
export const asDate = (s:string) => new Date(s + 'T12:00:00')
export const keyOf = (d:Date) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
export const dateLabel = (s:string) => asDate(s).toLocaleDateString('ko-KR',{month:'long',day:'numeric',weekday:'short'})
export function ranks(people:Person[]):Ranked[] {
  const counts:Record<string,number> = {}
  people.forEach(p => p.dates.forEach(d => counts[d]=(counts[d]||0)+1))
  return Object.entries(counts).map(([date,count])=>({date,count})).sort((a,b)=>b.count-a.count || a.date.localeCompare(b.date))
}
