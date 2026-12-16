import {useEffect,useState} from 'react'
import {ranks,type Person} from './types'
import {usePlan} from './lib/usePlan'
import {Header,Hero,Steps} from './components/Shell'
import Calendar from './components/Calendar'
import Participants from './components/Participants'
import PersonDialog from './components/PersonDialog'
import Analysis,{RankStrip} from './components/Analysis'
import Places from './components/Places'
import Invitation from './components/Invitation'
import Start from './components/Start'
import Icon from './components/Icon'
import './index.css'
import './responsive.css'
export default function App(){
 const {meetings,meeting,plan,update,status,error,retry,switchTo}=usePlan()
 const [creating,setCreating]=useState(false)
 const [step,setStep]=useState(0)
 const [editing,setEditing]=useState<Person|null|undefined>(undefined)
 const ranked=ranks(plan?.people||[],plan?.range)
 useEffect(()=>{document.title='모일날 · 모임 일정 조율'},[])
 const select=(selected:string)=>{if(plan)update({...plan,selected})}
 const choose=(d:string)=>{select(d);setStep(0)}
 function commit(p:Person){if(!plan)return
  const people=editing?plan.people.map(v=>v.id===p.id?p:v):[...plan.people,p]
  update({...plan,people});setEditing(undefined)
 }
 return <><Header status={status} retry={retry}/><main className="workspace"><Hero/>
 {meetings&&meetings.length>0&&<nav className="meeting-tabs" aria-label="모임 선택">{meetings.map(m=><button key={m.id} aria-pressed={!creating&&m.id===meeting?.id} onClick={()=>{setCreating(false);switchTo(m.id)}}>{m.title}</button>)}<button className="new-meeting" aria-pressed={creating} onClick={()=>setCreating(true)}><Icon name="plus" size={14}/>새 모임</button></nav>}
 {error&&plan&&<p className="sync-alert" role="alert">{error} <button onClick={retry}>다시 시도</button></p>}
 {creating||(meetings&&!meeting)?<Start key={String(creating)} first={!meeting} cancel={creating?()=>setCreating(false):undefined} done={id=>{switchTo(id);setCreating(false);setStep(0)}}/>:
 !plan||!meeting?<section className="panel waiting" role="status">{error || '모임 일정을 불러오고 있어요…'}{error&&<button onClick={retry}>다시 불러오기</button>}</section>:<>
 <Invitation key={meeting.id} meeting={meeting} people={plan.people} selected={plan.selected} removed={()=>switchTo('')}/><Steps step={step} setStep={setStep}/>
 {step===0?<><div className="planner-layout"><Calendar plan={plan} ranked={ranked} select={select}/><Participants plan={plan} update={update} edit={setEditing}/></div><RankStrip ranked={ranked} people={plan.people} choose={choose}/></>:step===1?<Analysis people={plan.people} ranked={ranked} choose={choose}/>:<Places ranked={ranked.slice(0,3)} people={plan.people} editLocations={()=>setStep(0)}/>}
 <div className="bottom-actions"><small><Icon name="info" size={15}/>초대 링크로 받은 응답은 자동으로 추가돼요. 직접 등록하고 수정할 수도 있어요.</small>{step<2&&<button className="primary" onClick={()=>{setStep(step+1);window.scrollTo({top:0,behavior:'smooth'})}}>{step===0?'공통 날짜 분석하기':'추천 장소 확인하기'}<Icon name="arrow" size={16}/></button>}</div>
 {editing!==undefined&&<PersonDialog person={editing} close={()=>setEditing(undefined)} commit={commit} remove={id=>{update({...plan,people:plan.people.filter(p=>p.id!==id)});setEditing(undefined)}}/>}</>}
 </main><footer className="footer"><span>모일날</span>함께하는 날을 더 쉽게<div>MEETING PLANNER</div></footer></>
}
