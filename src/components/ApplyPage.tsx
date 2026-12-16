import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { loadDirectory } from '../lib/directory'
import { readInvite, submitApplication, type Application, type Invite } from '../lib/store'
import { clampDate, inRange, keyOf } from '../types'
import { isAmbiguousLocation, resolveLocationInput, type Location, type LocationInput } from '../lib/locationSearch'
import ApplyCalendar from './ApplyCalendar'
import Icon from './Icon'
import LocationField from './LocationField'
import '../location-fields.css'
import '../apply.css'

type LinkState = { phase: 'loading' | 'invalid' | 'error' } | { phase: 'ready'; meeting: Invite }
const emptyLocation: LocationInput = { value: '', mode: 'query' }
const limit = <T,>(work: Promise<T>, ms = 15000) =>
  Promise.race([work, new Promise<never>((_, reject) => window.setTimeout(() => reject(Error('timeout')), ms))])

function Layout({ children }: { children: ReactNode }) {
  return <div className="apply-shell">
    <header className="apply-top"><div className="apply-top-inner">
      <div className="apply-brand"><span><Icon name="calendar" size={20} /></span>모일날</div>
      <span className="apply-header-label">참여자 응답</span>
    </div></header>
    <main className="apply-main">{children}</main>
    <footer className="apply-footer"><span>모일날 · 모임 일정 플래너</span><span>MEETING PLANNER</span></footer>
  </div>
}

function Notice({ title, children, kind = 'info' }: { title: string; children: ReactNode; kind?: 'info' | 'success' }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [title])
  return <section className="apply-notice" data-kind={kind}>
    <div className="apply-notice-icon"><Icon name={kind === 'success' ? 'check' : 'info'} size={27} /></div>
    <h1 ref={heading} tabIndex={-1}>{title}</h1>
    {children}
  </section>
}

function GuestForm({ token, meeting, onInvalid, onChanged }: { token: string; meeting: Invite; onInvalid: () => void; onChanged: (m: Invite) => void }) {
  const [dates, setDates] = useState<string[]>([])
  const [name, setName] = useState('')
  const [origin, setOrigin] = useState(emptyLocation)
  const [home, setHome] = useState(emptyLocation)
  const [directory, setDirectory] = useState<{ phase: 'loading' | 'ready' | 'error'; locations: Location[] }>({ phase: 'loading', locations: [] })
  const [directoryAttempt, setDirectoryAttempt] = useState(0)
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [uncertain, setUncertain] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [receipt, setReceipt] = useState<Application | null>(null)
  const pending = useRef<Application | null>(null)
  const sending = useRef(false)

  useEffect(() => {
    let live = true
    loadDirectory().then(({ locations }) => { if (live) setDirectory({ phase: 'ready', locations }) })
      .catch(() => { if (live) setDirectory({ phase: 'error', locations: [] }) })
    return () => { live = false }
  }, [directoryAttempt])

  const nameError = tried && !name.trim()
  const originAmbiguous = tried && isAmbiguousLocation(origin, directory.locations)
  const homeAmbiguous = tried && isAmbiguousLocation(home, directory.locations)
  const toggleDate = (date: string) => setDates(current => current.includes(date)
    ? current.filter(value => value !== date) : [...current, date].sort())

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sending.current || receipt) return
    setTried(true)
    setSubmitError('')
    if (!pending.current) {
      const form = event.currentTarget
      const missing = !dates.length ? 'dates' : !name.trim() ? 'name' :
        !origin.value.trim() || isAmbiguousLocation(origin, directory.locations) ? 'origin' :
          !home.value.trim() || isAmbiguousLocation(home, directory.locations) ? 'home' : null
      if (missing) {
        if (missing === 'dates') form.querySelector<HTMLButtonElement>('[data-apply-date]')?.focus()
        else (form.elements.namedItem(missing) as HTMLInputElement | null)?.focus()
        return
      }
      if (dates.length > 366) { setSubmitError('선택한 날짜를 366개 이하로 줄여 주세요.'); return }
      try {
        pending.current = {
          name: name.trim(), origin: resolveLocationInput(origin, directory.locations),
          home: resolveLocationInput(home, directory.locations), dates, requestId: crypto.randomUUID(),
        }
      } catch {
        setSubmitError('이 브라우저에서 안전하게 전송할 수 없어요. HTTPS 주소 또는 최신 브라우저에서 열어 주세요.')
        return
      }
    }
    const payload = pending.current
    sending.current = true
    setBusy(true)
    setUncertain(false)
    try {
      const result = await limit(submitApplication(token, meeting.meeting, payload))
      if (result === 'accepted') setReceipt(payload)
      else {
        // 링크가 폐기됐거나, 입력하는 동안 주최자가 기간을 바꾼 경우
        const fresh = await limit(readInvite(token))
        if (!fresh) { onInvalid(); return }
        pending.current = null
        onChanged(fresh)
        setDates(current => current.filter(d => inRange(d, fresh.range)))
        setSubmitError('주최자가 일정을 받는 기간을 바꿨어요. 날짜를 다시 확인하고 보내 주세요.')
      }
    } catch {
      setUncertain(true)
      setSubmitError('접수 결과를 확인하지 못했어요. 같은 응답으로 다시 시도하면 중복 저장되지 않아요.')
    } finally {
      sending.current = false
      setBusy(false)
    }
  }

  if (receipt) return <Notice title="응답이 접수됐어요" kind="success">
    <p>{receipt.name}님의 응답이 주최자에게 전달됐어요.</p>
    <div className="apply-receipt"><strong>{meeting.title.trim() || '모임 일정 조율'}</strong>
      <span><Icon name="calendar" size={16} /> 가능한 날짜 {receipt.dates.length}일 제출 완료</span></div>
    <p className="apply-notice-tip">이제 창을 닫아도 괜찮아요.</p>
  </Notice>

  return <>
    <section className="apply-hero" aria-labelledby="apply-title">
      <div className="apply-hero-copy">
        <div className="apply-eyebrow"><i /> MEETING INVITATION</div>
        <h1 id="apply-title">{meeting.title.trim() || '모임 일정 조율'}</h1>
        {meeting.description.trim() && <p className="apply-description">{meeting.description}</p>}
        <p className="apply-hero-prompt">가능한 날짜와 이동 위치를 알려 주세요.</p>
      </div>
      <div className="apply-illustration" aria-hidden="true"><Icon name="calendar" size={63} /><span><Icon name="check" size={20} /></span></div>
    </section>
    <form className="apply-form" noValidate onSubmit={submit}>
      <fieldset className="apply-form-fields" aria-label="신청 정보" disabled={busy || uncertain}>
        <ApplyCalendar key={`${meeting.range.from}~${meeting.range.to}`} range={meeting.range} initial={clampDate(meeting.selected > keyOf(new Date()) ? meeting.selected : keyOf(new Date()), meeting.range)} dates={dates} onToggle={toggleDate} error={tried && !dates.length} />
        <section className="apply-card apply-details" aria-labelledby="apply-details-title">
          <div className="apply-card-heading"><span className="apply-step">02</span><div>
            <h2 id="apply-details-title">참여자 정보</h2><p>이름과 모임 전후에 이동할 위치를 입력해 주세요.</p>
          </div></div>
          <div className="apply-detail-fields">
            <div><label htmlFor="apply-name">이름</label>
              <input id="apply-name" name="name" type="text" autoComplete="name" maxLength={80} required
                placeholder="참여자 이름" value={name} aria-invalid={nameError || undefined}
                aria-describedby={nameError ? 'apply-name-error' : undefined} onChange={e => setName(e.target.value)} />
              {nameError && <p id="apply-name-error" className="apply-field-error" role="alert">이름을 입력해 주세요.</p>}
            </div>
            <div><LocationField field="origin" input={origin} onChange={setOrigin} {...directory} requiredError={tried && !origin.value.trim()} />
              {originAmbiguous && <p className="apply-field-error" role="alert">출발지의 지역이나 노선을 함께 입력해 주세요.</p>}
            </div>
            <div><LocationField field="home" input={home} onChange={setHome} {...directory} requiredError={tried && !home.value.trim()} />
              {homeAmbiguous && <p className="apply-field-error" role="alert">귀가 위치의 지역이나 노선을 함께 입력해 주세요.</p>}
            </div>
            {directory.phase === 'error' && <div className="apply-directory-error" role="status"><span>추천 위치를 불러오지 못했어요. 직접 입력할 수도 있어요.</span>
              <button type="button" onClick={() => { setDirectory({ phase: 'loading', locations: [] }); setDirectoryAttempt(n => n + 1) }}>다시 시도</button></div>}
            <div className="apply-privacy"><Icon name="pin" size={16} /><p>가까운 역이나 동네 이름이면 충분해요. 상세 주소는 입력하지 않아도 돼요.
              이름·위치·날짜는 주최자만 볼 수 있고, 주최자가 모임을 지우면 함께 삭제돼요. <a href={`${import.meta.env.BASE_URL}privacy.html`} target="_blank" rel="noreferrer">개인정보 안내</a></p></div>
          </div>
        </section>
      </fieldset>
      {submitError && <p className="apply-submit-error" role="alert"><Icon name="info" size={17} />{submitError}</p>}
      <div className="apply-actions"><p><Icon name="info" size={16} /> 응답은 주최자에게 전달돼요.</p>
        <button className="apply-button" type="submit" disabled={busy}>{busy ? '전송 중…' : uncertain ? '같은 응답 다시 전송' : '응답 보내기'}<Icon name="arrow" size={18} /></button>
      </div>
    </form>
  </>
}

function Invitation({ token }: { token: string }) {
  const [state, setState] = useState<LinkState>({ phase: 'loading' })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!token) { setState({ phase: 'invalid' }); return }
    let live = true
    limit(readInvite(token)).then(meeting => { if (live) setState(meeting ? { phase: 'ready', meeting } : { phase: 'invalid' }) })
      .catch(() => { if (live) setState({ phase: 'error' }) })
    return () => { live = false }
  }, [token, attempt])
  return <Layout>
    {state.phase === 'ready' ? <GuestForm token={token} meeting={state.meeting} onInvalid={() => setState({ phase: 'invalid' })} onChanged={meeting => setState({ phase: 'ready', meeting })} /> :
      state.phase === 'invalid' ? <Notice title="사용할 수 없는 초대 링크예요"><p>링크가 올바르지 않거나 주최자가 폐기했어요. 주최자에게 새 초대 링크를 요청해 주세요.</p></Notice> :
      state.phase === 'error' ? <Notice title="초대 정보를 불러오지 못했어요"><p>인터넷 연결을 확인한 뒤 다시 시도해 주세요.</p>
        <button type="button" className="apply-button" onClick={() => { setState({ phase: 'loading' }); setAttempt(n => n + 1) }}>다시 시도</button></Notice> :
      <div className="apply-notice" role="status"><span className="apply-notice-icon"><Icon name="clock" size={27} /></span><p>초대 정보를 확인하고 있어요.</p></div>}
  </Layout>
}

export default function ApplyPage({ token }: { token: string }) {
  return <Invitation key={token} token={token} />
}
