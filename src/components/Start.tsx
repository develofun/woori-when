import { useState, type FormEvent } from 'react'
import { createMeeting } from '../lib/store'
import Icon from './Icon'
import RangeFields, { validRange } from './RangeFields'
import type { DateRange } from '../types'
/** 첫 모임(또는 새 모임)을 만드는 양식 */
export default function Start({ first, done, cancel }: { first: boolean; done: (id: string) => void; cancel?: () => void }) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [range, setRange] = useState<DateRange>({ from: '', to: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || !title.trim() || !validRange(range)) return
    setBusy(true); setError('')
    try { done(await createMeeting(title.trim(), description.trim(), range)) }
    catch { setError('모임을 만들지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.'); setBusy(false) }
  }
  return <section className="panel start-panel" aria-labelledby="start-title">
    <div className="eyebrow"><i/>NEW MEETING</div>
    <h2 id="start-title">{first ? '첫 모임을 만들어 보세요' : '새 모임 만들기'}</h2>
    <p>모임을 만들고 초대 링크를 보내면, 참여자의 응답이 이 화면에 바로 모여요. 회원가입은 필요 없어요.</p>
    <form className="invite-editor" onSubmit={submit}>
      <label>모임 주제<input required maxLength={100} value={title} placeholder="예: 동창 모임" onChange={e => setTitle(e.target.value)}/></label>
      <label>모임 설명 <small>선택</small><textarea rows={3} maxLength={1000} value={description}
        placeholder="참여자에게 전할 내용을 적어 주세요." onChange={e => setDescription(e.target.value)}/></label>
      <RangeFields value={range} onChange={setRange}/>
      <div className="start-actions">{cancel && <button type="button" onClick={cancel}>취소</button>}
        <button className="primary" disabled={busy || !title.trim() || !validRange(range)}>{busy ? '만드는 중…' : '모임 만들기'}<Icon name="arrow" size={16}/></button></div>
      {error && <p role="alert">{error}</p>}
    </form>
    <p className="start-note"><Icon name="info" size={14}/> 이름·위치·날짜는 서버에 저장되고 주최자만 볼 수 있어요. <a href={`${import.meta.env.BASE_URL}privacy.html`} target="_blank" rel="noreferrer">개인정보 안내</a></p>
  </section>
}
