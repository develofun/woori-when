import Icon from './Icon'
import Illustration from './Illustration'
const steps=['참여자·날짜 설정','공통 날짜 분석','날짜별 장소 추천']
export function Header({status,retry}:{status:string;retry?:()=>void}){return <header className="topbar"><div className="topbar-inner"><div className="brand"><span className="brand-logo"><Icon name="calendar" size={29}/><i/></span>모일날</div><span className="brand-divider"/><span className="brand-caption">모임 일정 플래너</span>
 <div className="save-status" role="status"><Icon name="cloud" size={17}/>{status==='연결 확인 필요'&&retry?<button onClick={retry}>{status}</button>:status}<i/></div></div></header>}
export function Hero(){return <section className="hero"><div><div className="hero-kicker"><i/>MEETING PLANNER</div><h1>모임 일정 조율<span>.</span></h1><p>함께할 날짜를 찾고, 모두에게 편한 장소를 정해 보세요.</p></div><Illustration/></section>}
export function Steps({step,setStep}:{step:number;setStep:(s:number)=>void}){return <nav className="steps" aria-label="일정 조율 단계">{steps.map((text,i)=><button key={text} className={step===i?'current':''} aria-current={step===i?'step':undefined} onClick={()=>setStep(i)}><small>0{i+1}</small><b>{text}</b><Icon name={(['calendar','chart','pin'] as const)[i]} size={18}/></button>)}</nav>}
