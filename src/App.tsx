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
import Icon from './components/Icon'
import './index.css'
import './responsive.css'
export default function App(){
 const {plan,update,status,error,retry}=usePlan()
 const [step,setStep]=useState(0)
 const [editing,setEditing]=useState<Person|null|undefined>(undefined)
 const ranked=ranks(plan?.people||[])
 useEffect(()=>{document.title='모일날 · 모임 일정 조율'},[])
 const select=(selected:string)=>{if(plan)update({...plan,selected})}
 const choose=(d:string)=>{select(d);setStep(0)}
 function commit(p:Person){if(!plan)return
  const people=editing?plan.people.map(v=>v.id===p.id?p:v):[...plan.people,p]
  update({...plan,people});setEditing(undefined)
 }
 return <><Header status={status} retry={retry}/><main className="workspace"><Hero/>{plan && <Invitation/>}<Steps step={step} setStep={setStep}/>
 {!plan?<section className="panel waiting" role="status">{error || '모임 일정을 불러오고 있어요…'}{error&&<button onClick={retry}>다시 불러오기</button>}</section>:<>
 {step===0?<><div className="planner-layout"><Calendar plan={plan} ranked={ranked} select={select}/><Participants plan={plan} update={update} edit={setEditing}/></div><RankStrip ranked={ranked} people={plan.people} choose={choose}/></>:step===1?<Analysis people={plan.people} ranked={ranked} choose={choose}/>:<Places ranked={ranked.slice(0,3)} people={plan.people} saveStatus={status} editLocations={()=>setStep(0)}/>}
 <div className="bottom-actions"><small><Icon name="info" size={15}/>예시 모임으로 시작해요. 참여자와 일정을 자유롭게 수정하세요.</small>{step<2&&<button className="primary" onClick={()=>{setStep(step+1);window.scrollTo({top:0,behavior:'smooth'})}}>{step===0?'공통 날짜 분석하기':'추천 장소 확인하기'}<Icon name="arrow" size={16}/></button>}</div>
 {editing!==undefined&&<PersonDialog person={editing} close={()=>setEditing(undefined)} commit={commit} remove={id=>{update({...plan,people:plan.people.filter(p=>p.id!==id)});setEditing(undefined)}}/>}</>}
 </main><footer className="footer"><span>모일날</span>함께하는 날을 더 쉽게<div>MEETING PLANNER</div></footer></>
}
