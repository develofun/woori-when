import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api } from '../lib/api'
import Icon from './Icon'
import './invitation.css'
type Meeting = { title: string; description: string; token: string | null }
async function request(path: string, method = 'GET', data?: unknown): Promise<Meeting> {
  const response = await api(path, { method, cache: 'no-store', headers: { 'Content-Type': 'application/json' },
    body: data === undefined ? undefined : JSON.stringify(data) })
  if (!response.ok) throw Error('변경을 반영하지 못했어요. 연결을 확인하고 다시 시도해 주세요.')
  return response.json()
}
function Envelope() {
  return <svg viewBox="0 0 36 36" width="31" height="31" fill="none" aria-hidden="true">
    <path d="m4 13 14-9 14 9v17H4z" fill="#dde6ec" stroke="currentColor" strokeWidth="1.4"/>
    <rect x="10" y="5" width="16" height="18" rx="1.5" fill="#fffaf4" stroke="currentColor" strokeWidth="1.4"/>
    <path d="M14 10h8m-8 4h6" stroke="#dc925d" strokeWidth="1.8" strokeLinecap="round"/>
    <path d="m4 13 14 10 14-10v17H4z" fill="#e8eff3" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.4"/>
    <path d="m5 29 9-9m17 9-9-9" stroke="currentColor" strokeWidth="1.4"/>
  </svg>
}
export default function Invitation() {
  const [meeting, setMeeting] = useState<Meeting | null>(null)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [confirm, setConfirm] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const linkInput = useRef<HTMLInputElement>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  useEffect(() => {
    let live = true
    request('meeting').then(m => { if (live) { setMeeting(m); setTitle(m.title); setDescription(m.description); setError('') } })
      .catch(() => { if (live) setError('모임 정보를 불러오지 못했어요.') })
    return () => { live = false }
  }, [attempt])
  useEffect(() => { if (open) dialog.current?.showModal(); else dialog.current?.close() }, [open])
  const prefix = window.location.pathname.replace(/\/$/, '')
  const url = meeting?.token ? `${window.location.origin}${prefix}/apply/${meeting.token}` : ''
  async function change(method: string, action: 'invite' | 'edit') {
    if (busy) return
    setBusy(true); setMessage(''); setError('')
    try {
      const m = action === 'edit' ? await request('meeting', 'PUT', { title: title.trim(), description: description.trim() })
        : await request('meeting/invite', method)
      setMeeting(m); setConfirm(false)
      setMessage(action === 'edit' ? '모임 소개를 저장했어요.' : method === 'POST' ? '초대 링크를 만들었어요.' : '기존 초대 링크를 폐기했어요.')
    } catch (e) { setError(e instanceof Error ? e.message : '다시 시도해 주세요.') }
    finally { setBusy(false) }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(url); setMessage('초대 링크를 복사했어요.') }
    catch { linkInput.current?.focus(); linkInput.current?.select(); setMessage('선택된 주소를 직접 복사해 주세요.') }
  }
  function save(e: FormEvent) { e.preventDefault(); if (title.trim()) void change('PUT', 'edit') }
  function show() { setOpen(true); setConfirm(false); setMessage(''); if (meeting) setError('') }
  return <><section className="invite-band" aria-label="참여자 초대">
    <div className="invite-seal"><Envelope /></div><div className="invite-summary">
      <div className="invite-tag">모임 초대장</div><h2>{meeting?.title || '참여자를 초대해 보세요'}</h2>
      <p>{meeting?.description || '초대 링크 하나로 가능한 날짜와 이동 위치를 받아보세요.'}</p>
    </div><button className="invite-open" onClick={show}><Icon name="users" size={16}/>참여자 초대<Icon name="right" size={13}/></button>
  </section><dialog ref={dialog} className="edit-dialog invite-dialog" aria-labelledby="invite-title"
    onCancel={() => setOpen(false)} onClick={e => { if (e.target === dialog.current) setOpen(false) }}>
    <div className="dialog-top"><div className="eyebrow"><i/>MEETING INVITATION</div>
      <button onClick={() => setOpen(false)} aria-label="닫기"><Icon name="close"/></button></div>
    <h2 id="invite-title">참여자 초대</h2><p>모임 소개를 작성하고, 참여자에게 신청 링크를 보내세요.</p>
    {meeting ? <><form onSubmit={save} className="invite-editor"><label>모임 주제
      <input required maxLength={100} value={title} onChange={e => setTitle(e.target.value)}/></label>
      <label>모임 설명 <small>선택</small><textarea value={description} rows={3} maxLength={1000}
        placeholder="참여자에게 전할 내용을 적어 주세요." onChange={e => setDescription(e.target.value)}/></label>
      <button className="invite-secondary" disabled={busy || !title.trim()}><Icon name="check" size={15}/>소개 저장</button></form>
      <div className="invite-links"><h3>참여자 신청 링크</h3>
      <p>링크를 받은 사람은 자신의 일정만 제출할 수 있어요. 링크를 만든 뒤에는 이 브라우저에서 모임을 관리해 주세요.</p>
      {url ? <><label className="invite-url"><input readOnly aria-label="초대 주소" ref={linkInput} value={url}/>
        <button onClick={copy}>복사</button></label><div className="invite-link-actions"><a href={url} target="_blank" rel="noreferrer">신청 페이지 열기 ↗</a>
        <button disabled={busy} onClick={() => confirm ? void change('DELETE', 'invite') : setConfirm(true)}>
          {confirm ? '기존 링크 폐기 확인' : '링크 폐기'}</button></div></>
      : <button className="primary" disabled={busy} onClick={() => void change('POST', 'invite')}><Icon name="plus" size={15}/>초대 링크 만들기</button>}
      </div></> : !error && <p>모임 정보를 불러오고 있어요…</p>}
      {error && <p role="alert">{error} {!meeting && <button onClick={() => setAttempt(a => a+1)}>다시 시도</button>}</p>}
      <div className="invite-feedback" role="status">{message}</div>
  </dialog></>
}
