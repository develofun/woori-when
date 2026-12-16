import {dateLabel,type Ranked,type Person} from '../types'
import Icon from './Icon'
type Props={ranked:Ranked[];people:Person[];choose:(d:string)=>void}
export function RankStrip({ranked,choose,people}:Props){return <div className="rank-strip"><div className="strip-title"><Icon name="trophy" size={19}/><strong>실시간 TOP 3</strong></div><div className="strip-dates">{ranked.slice(0,3).map((r,i)=><button key={r.date} onClick={()=>choose(r.date)}><b>{i+1}위</b>{dateLabel(r.date)}<span>{r.count}/{people.length}명</span></button>)}{!ranked.length&&<small>참석 가능한 날짜를 체크해 주세요.</small>}</div></div>}
export default function Analysis({ranked,people,choose}:Props){return <section className="panel analysis"><div className="eyebrow"><i/>DATE INSIGHTS</div><h2>공통 가능 날짜 분석</h2><p>참석 가능한 인원이 많은 순서로 날짜를 비교하세요.</p>
 <div className="best-grid">{ranked.slice(0,3).map((r,i)=><button onClick={()=>choose(r.date)} key={r.date} className="best-card"><small><Icon name="trophy" size={15}/> TOP {i+1}</small><strong>{dateLabel(r.date)}</strong><b>{r.count}명 <em>/ {people.length}명 가능</em></b><span className="bar-track"><span style={{width:`${r.count/people.length*100}%`}}/></span></button>)}</div>
 <div className="analysis-sub"><h3>날짜별 참석 현황</h3><small>동률일 때는 이른 날짜가 우선입니다.</small></div>
 {ranked.length>0?<div className="analysis-table"><div className="table-line table-head"><span>순위</span><span>가능 날짜</span><span>참석자</span><span>가능 인원</span></div>{ranked.map((r,i)=><button className="table-line" onClick={()=>choose(r.date)} key={r.date}><b>{i+1}</b><strong>{dateLabel(r.date)}</strong><span>{people.filter(p=>p.dates.includes(r.date)).map(p=>p.name).join(', ')}</span><small>{r.count}명</small></button>)}</div>:<p className="empty-msg">아직 참석 가능한 날짜가 없어요. 첫 단계에서 참석 여부를 체크해 주세요.</p>}
 </section>}
