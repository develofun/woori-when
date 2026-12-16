import {asDate,clampDate,inRange,keyOf,rangeLabel,type Plan,type Ranked} from '../types'
import Icon from './Icon'
const weekdays=['일','월','화','수','목','금','토']
type Props={plan:Plan; ranked:Ranked[];select:(s:string)=>void}
export default function Calendar({plan,ranked,select}:Props){
 const d=asDate(plan.selected), y=d.getFullYear(),m=d.getMonth()
 const start=new Date(y,m,1).getDay()
 const length=Math.ceil((start+new Date(y,m+1,0).getDate())/7)*7
 const {range}=plan
 const canMove=(n:number)=>n<0?inRange(keyOf(new Date(y,m,0)),{from:range.from,to:''}):inRange(keyOf(new Date(y,m+1,1)),{from:'',to:range.to})
 function moveMonth(n:number){select(clampDate(keyOf(new Date(y,m+n,1)),range))}
 return <section className="panel calendar-panel">
  <div className="panel-heading"><div className="eyebrow"><i/>SCHEDULE CALENDAR</div>
   <div className="calendar-head"><h2>가능 날짜 캘린더</h2>
    <div className="month-switch"><button aria-label="이전 달" disabled={!canMove(-1)} onClick={()=>moveMonth(-1)}><Icon name="left" size={15}/></button>
     <b>{y}년 {m+1}월</b><button aria-label="다음 달" disabled={!canMove(1)} onClick={()=>moveMonth(1)}><Icon name="right" size={15}/></button>
    </div></div><p>날짜를 선택하고 참여자의 참석 가능 여부를 체크하세요.</p>{rangeLabel(range)&&<p className="range-note"><Icon name="calendar" size={14}/>일정을 받는 기간 <b>{rangeLabel(range)}</b></p>}</div>
  <div className="calendar-grid"><div className="week-row">{weekdays.map(w=><span key={w}>{w}</span>)}</div>
   <div className="day-grid">{Array.from({length},(_,i)=>{
    const date=new Date(y,m,i-start+1),key=keyOf(date),outside=date.getMonth()!==m
    const rank=ranked.findIndex(r=>r.date===key),count=rank<0?0:ranked[rank].count
    const top=rank>=0&&rank<3,active=key===plan.selected
    return <button key={key} disabled={!inRange(key,range)} onClick={()=>select(key)} aria-pressed={active} aria-label={`${key}, ${count}명 가능`}
     className={`day ${outside?'outside':''} ${top?'top-day':''} ${active?'selected':''} ${i%7===0?'sunday':''}`}>
     <span className="day-num">{date.getDate()}</span>{top&&!outside&&<small className="rank-tag">TOP {rank+1}</small>}
     {!outside&&count>0&&<span className={'count-tag '+(count===plan.people.length?'full':'')}><span/>{count}명 가능</span>}
    </button>
   })}</div></div>
  <div className="legend"><span><i className="l-navy"/>선택한 날짜</span><span><i className="l-orange"/>TOP 3 날짜</span><span><i className="l-green"/>참석 가능 인원</span></div>
 </section>
}
