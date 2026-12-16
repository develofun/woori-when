import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { api } from '../lib/api'
import { isAmbiguousLocation, makeLocationOptions, resolveLocationInput, type Location, type LocationInput } from '../lib/locationSearch'
import ApplyCalendar from './ApplyCalendar'
import Icon from './Icon'
import LocationField from './LocationField'
import '../location-fields.css'
import '../apply.css'

type Meeting = { title: string; description: string; selected: string }
type LinkState = { phase: 'loading' | 'invalid' | 'error' } | { phase: 'ready'; meeting: Meeting }
type Submission = { name: string; origin: string; home: string; dates: string[]; requestId: string }
const invalidLink = (status: number) => [401, 403, 404, 410].includes(status)
const emptyLocation: LocationInput = { value: '', mode: 'query' }
const yearPattern = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/
function readMeeting(value: unknown): Meeting {
  if (!value || typeof value !== 'object') throw new Error()
  const { title, description, selected } = value as Partial<Meeting>
  if (typeof title !== 'string' || typeof description !== 'string' || typeof selected !== 'string' || !yearPattern.test(selected)) throw new Error()
  const date = new Date(`${selected}T00:00:00Z`)
  if (selected.startsWith('0000') || !Number.isFinite(+date) || date.toISOString().slice(0, 10) !== selected) throw new Error()
  return { title, description, selected }
}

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

function GuestForm({ path, meeting, onInvalid }: { path: string; meeting: Meeting; onInvalid: () => void }) {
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
  const [receipt, setReceipt] = useState<Submission | null>(null)
  const pending = useRef<Submission | null>(null)
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => { request.current?.abort(); request.current = null }, [])

  useEffect(() => {
    const controller = new AbortController()
    api('location-directory', { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error()
      const { locations } = await response.json()
      if (!Array.isArray(locations)) throw new Error()
      if (!controller.signal.aborted) setDirectory({ phase: 'ready', locations: makeLocationOptions(locations) })
    }).catch(() => {
      if (!controller.signal.aborted) setDirectory({ phase: 'error', locations: [] })
    })
    return () => controller.abort()
  }, [directoryAttempt])

  const nameError = tried && !name.trim()
  const originAmbiguous = tried && isAmbiguousLocation(origin, directory.locations)
  const homeAmbiguous = tried && isAmbiguousLocation(home, directory.locations)
  const toggleDate = (date: string) => setDates(current => current.includes(date)
    ? current.filter(value => value !== date) : [...current, date].sort())

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (request.current || receipt) return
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
      if (dates.length > 3660) { setSubmitError('선택한 날짜를 3,660개 이하로 줄여 주세요.'); return }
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
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setUncertain(false)
    const timeout = window.setTimeout(() => controller.abort(), 15000)
    try {
      const response = await api(path, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload), signal: controller.signal,
      })
      if (request.current !== controller) return
      if (invalidLink(response.status)) { onInvalid(); return }
      if (response.ok) { setReceipt(payload); return }
      if (response.status >= 500 || response.status === 408) throw new Error()
      pending.current = null
      setSubmitError(response.status === 422 ? '신청 정보를 저장할 수 없어요. 이름, 날짜와 위치를 다시 확인해 주세요.' :
        response.status === 409 ? '지금은 신청을 접수할 수 없어요. 주최자에게 문의해 주세요.' :
          '신청을 전송하지 못했어요. 잠시 뒤 다시 시도해 주세요.')
    } catch {
      if (request.current === controller) {
        setUncertain(true)
        setSubmitError('접수 결과를 확인하지 못했어요. 같은 응답으로 다시 시도하면 중복 저장되지 않아요.')
      }
    } finally {
      window.clearTimeout(timeout)
      if (request.current === controller) { request.current = null; setBusy(false) }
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
        <ApplyCalendar initial={meeting.selected} dates={dates} onToggle={toggleDate} error={tried && !dates.length} />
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
            <div className="apply-privacy"><Icon name="pin" size={16} /><p>가까운 역이나 동네 이름이면 충분해요. 상세 주소는 입력하지 않아도 돼요.</p></div>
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
  const path = `apply/${encodeURIComponent(token)}`
  useEffect(() => {
    if (!token) { setState({ phase: 'invalid' }); return }
    const controller = new AbortController()
    let active = true
    const timeout = window.setTimeout(() => controller.abort(), 15000)
    api(path, { signal: controller.signal, cache: 'no-store' }).then(async response => {
      if (invalidLink(response.status)) {
        if (active) setState({ phase: 'invalid' })
        return
      }
      if (!response.ok) throw new Error()
      const meeting = readMeeting(await response.json())
      if (active) setState({ phase: 'ready', meeting })
    }).catch(() => { if (active) setState({ phase: 'error' }) }).finally(() => window.clearTimeout(timeout))
    return () => { active = false; window.clearTimeout(timeout); controller.abort() }
  }, [path, token, attempt])
  return <Layout>
    {state.phase === 'ready' ? <GuestForm path={path} meeting={state.meeting} onInvalid={() => setState({ phase: 'invalid' })} /> :
      state.phase === 'invalid' ? <Notice title="사용할 수 없는 초대 링크예요"><p>링크가 올바르지 않거나 주최자가 폐기했어요. 주최자에게 새 초대 링크를 요청해 주세요.</p></Notice> :
      state.phase === 'error' ? <Notice title="초대 정보를 불러오지 못했어요"><p>인터넷 연결을 확인한 뒤 다시 시도해 주세요.</p>
        <button type="button" className="apply-button" onClick={() => { setState({ phase: 'loading' }); setAttempt(n => n + 1) }}>다시 시도</button></Notice> :
      <div className="apply-notice" role="status"><span className="apply-notice-icon"><Icon name="clock" size={27} /></span><p>초대 정보를 확인하고 있어요.</p></div>}
  </Layout>
}

export default function ApplyPage({ token }: { token: string }) {
  return <Invitation key={token} token={token} />
}
