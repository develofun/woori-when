import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createInvite, editMeeting, removeMeeting, revokeInvite, type Meeting } from '../lib/store'
import { applyLink, manageLink } from '../lib/route'
import Icon from './Icon'
import RangeFields, { validRange } from './RangeFields'
import { inRange, rangeLabel, type Person } from '../types'
import './invitation.css'
function Envelope() {
  return <svg viewBox="0 0 36 36" width="31" height="31" fill="none" aria-hidden="true">
    <path d="m4 13 14-9 14 9v17H4z" fill="#dde6ec" stroke="currentColor" strokeWidth="1.4"/>
    <rect x="10" y="5" width="16" height="18" rx="1.5" fill="#fffaf4" stroke="currentColor" strokeWidth="1.4"/>
    <path d="M14 10h8m-8 4h6" stroke="#dc925d" strokeWidth="1.8" strokeLinecap="round"/>
    <path d="m4 13 14 10 14-10v17H4z" fill="#e8eff3" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.4"/>
    <path d="m5 29 9-9m17 9-9-9" stroke="currentColor" strokeWidth="1.4"/>
  </svg>
}
export default function Invitation({ meeting, people, selected, removed }: { meeting: Meeting; people: Person[]; selected: string; removed: () => void }) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [confirm, setConfirm] = useState<'' | 'revoke' | 'remove'>('')
  const dialog = useRef<HTMLDialogElement>(null)
  const linkInput = useRef<HTMLInputElement>(null)
  const [title, setTitle] = useState(meeting.title)
  const [description, setDescription] = useState(meeting.description)
  const [range, setRange] = useState(meeting.range)
  const excluded = people.filter(p => p.dates.some(d => inRange(d, meeting.range) && !inRange(d, range))).length
  useEffect(() => { if (open) dialog.current?.showModal(); else dialog.current?.close() }, [open])
  const url = meeting.invite ? applyLink(meeting.invite) : ''
  async function run(work: () => Promise<void>, success: string) {
    if (busy) return
    setBusy(true); setMessage(''); setError('')
    if (!navigator.onLine) { setError('인터넷에 연결한 뒤 다시 시도해 주세요.'); setBusy(false); return }
    try { await work(); setConfirm(''); setMessage(success) }
    catch { setError('변경을 반영하지 못했어요. 연결을 확인하고 다시 시도해 주세요.') }
    finally { setBusy(false) }
  }
  async function copy(text: string, success: string) {
    try { await navigator.clipboard.writeText(text); setMessage(success) }
    catch { linkInput.current?.focus(); linkInput.current?.select(); setMessage('선택된 주소를 직접 복사해 주세요.') }
  }
  async function share() {
    try { await navigator.share({ title: meeting.title, text: `‘${meeting.title}’ 가능한 날짜를 알려 주세요.`, url }) } catch { /* 공유 취소 */ }
  }
  function save(e: FormEvent) { e.preventDefault(); if (title.trim() && validRange(range)) void run(() => editMeeting(meeting, title.trim(), description.trim(), range), '모임 소개를 저장했어요.') }
  function show() { setOpen(true); setConfirm(''); setMessage(''); setError(''); setTitle(meeting.title); setDescription(meeting.description); setRange(meeting.range) }
  return <><section className="invite-band" aria-label="참여자 초대">
    <div className="invite-seal"><Envelope /></div><div className="invite-summary">
      <div className="invite-tag">모임 초대장</div><h2>{meeting.title}</h2>
      <p>{meeting.description || '초대 링크 하나로 가능한 날짜와 이동 위치를 받아보세요.'}</p>{rangeLabel(meeting.range) && <p className="range-note"><Icon name="calendar" size={13}/>{rangeLabel(meeting.range)}</p>}
    </div><button className="invite-open" onClick={show}><Icon name="users" size={16}/>참여자 초대<Icon name="right" size={13}/></button>
  </section><dialog ref={dialog} className="edit-dialog invite-dialog" aria-labelledby="invite-title"
    onCancel={() => setOpen(false)} onClick={e => { if (e.target === dialog.current) setOpen(false) }}>
    <div className="dialog-top"><div className="eyebrow"><i/>MEETING INVITATION</div>
      <button onClick={() => setOpen(false)} aria-label="닫기"><Icon name="close"/></button></div>
    <h2 id="invite-title">참여자 초대</h2><p>모임 소개를 작성하고, 참여자에게 신청 링크를 보내세요.</p>
    <form onSubmit={save} className="invite-editor"><label>모임 주제
      <input required maxLength={100} value={title} onChange={e => setTitle(e.target.value)}/></label>
      <label>모임 설명 <small>선택</small><textarea value={description} rows={3} maxLength={1000}
        placeholder="참여자에게 전할 내용을 적어 주세요." onChange={e => setDescription(e.target.value)}/></label>
      <RangeFields value={range} onChange={setRange}/>
      {validRange(range) && excluded > 0 && <small className="range-warning" role="status">이 기간으로 바꾸면 {excluded}명의 응답 중 기간 밖 날짜가 집계에서 빠져요. 응답은 지워지지 않고, 기간을 되돌리면 다시 나타나요.</small>}
      <button className="invite-secondary" disabled={busy || !title.trim() || !validRange(range)}><Icon name="check" size={15}/>소개 저장</button></form>
    <div className="invite-links"><h3>참여자 신청 링크</h3>
      <p>링크를 받은 사람은 자신의 일정만 제출할 수 있어요. 제출한 응답은 이 화면에 바로 나타나요.</p>
      {url ? <><label className="invite-url"><input readOnly aria-label="초대 주소" ref={linkInput} value={url}/>
        <button type="button" onClick={() => void copy(url, '초대 링크를 복사했어요.')}>복사</button>
        {'share' in navigator && <button type="button" onClick={() => void share()}>보내기</button>}</label>
        <div className="invite-link-actions"><a href={url} target="_blank" rel="noreferrer">신청 페이지 열기 ↗</a>
        <button disabled={busy} onClick={() => confirm === 'revoke' ? void run(() => revokeInvite(meeting), '기존 초대 링크를 폐기했어요.') : setConfirm('revoke')}>
          {confirm === 'revoke' ? '기존 링크 폐기 확인' : '링크 폐기'}</button></div></>
      : <button className="primary" disabled={busy} onClick={() => void run(() => createInvite(meeting, selected), '초대 링크를 만들었어요.')}><Icon name="plus" size={15}/>초대 링크 만들기</button>}
    </div>
    <div className="invite-links"><h3>모임 관리</h3>
      <p>이 모임은 이 기기에서만 관리할 수 있어요. 앱을 지우거나 기기를 바꿀 때를 대비해 관리용 링크를 보관하세요. 링크를 가진 사람은 참여자 정보를 모두 볼 수 있으니 공유하지 마세요.</p>
      <div className="invite-link-actions"><a href={manageLink(meeting.manageKey)} onClick={e => { e.preventDefault(); void copy(manageLink(meeting.manageKey), '관리용 링크를 복사했어요. 나만 보는 곳에 보관하세요.') }}>관리용 링크 복사</a>
        <button disabled={busy} onClick={() => confirm === 'remove' ? void run(async () => { await removeMeeting(meeting); removed() }, '모임을 삭제했어요.') : setConfirm('remove')}>
          {confirm === 'remove' ? '참여자 정보까지 모두 삭제' : '모임 삭제'}</button></div>
    </div>
      {error && <p role="alert">{error}</p>}
      <div className="invite-feedback" role="status">{message}</div>
  </dialog></>
}
