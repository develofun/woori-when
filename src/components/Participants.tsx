import {dateLabel,type Plan,type Person} from '../types'
import Icon from './Icon'
import '../location-fields.css'
type Props={plan:Plan; update:(p:Plan)=>void;edit:(p:Person|null)=>void}
export default function Participants({plan,update,edit}:Props){
 const count=plan.people.filter(p=>p.dates.includes(plan.selected)).length
 function toggle(id:string){update({...plan,people:plan.people.map(p=>p.id!==id?p:{...p,dates:p.dates.includes(plan.selected)?p.dates.filter(d=>d!==plan.selected):[...p.dates,plan.selected]})})}
 return <aside className="panel people-panel"><div className="panel-heading">
  <div className="eyebrow"><i/>PARTICIPANTS</div><div className="people-title"><h2>참여자 관리</h2><span className="total-count">{plan.people.length}명</span></div>
  <p className="people-location-note"><Icon name="pin" size={14}/>서울·경기·인천의 역과 동네를 검색하세요.</p></div>
  <div className="people-body"><div className="selected-info"><div className="selected-info-left"><Icon name="calendar" size={21}/><div><small>선택한 날짜</small><strong>{dateLabel(plan.selected)}</strong></div></div>
  <div className="attend-count"><b>{count}</b><span> / {plan.people.length}명</span><small>참석 가능</small></div></div>
  <div className="roster-label"><b>참여자 목록</b><span>참석 여부</span></div>
  <div className="roster">{plan.people.map((p,i)=>{const on=p.dates.includes(plan.selected)
   return <div className="person-row" key={p.id}><button className="person-edit" onClick={()=>edit(p)} title={`${p.name} 정보 수정`}>
    <span className={`avatar av${i%5}`}>{p.name.slice(0,1)}</span><span className="person-copy"><b>{p.name}</b><small>{p.origin} <span>→</span> {p.home}</small></span>
   </button><button className={'toggle '+(on?'on':'')} onClick={()=>toggle(p.id)} role="checkbox" aria-checked={on} aria-label={`${p.name} 참석 가능`}>{on&&<Icon name="check" size={14}/>}</button></div>
  })}</div>{!plan.people.length&&<p className="muted">첫 참여자를 등록해 주세요.</p>}
  <button className="add-person" onClick={()=>edit(null)}><Icon name="plus" size={16}/>참여자 추가</button></div>
 </aside>
}
