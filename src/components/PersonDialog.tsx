import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { api } from '../lib/api'
import type { Person } from '../types'
import Icon from './Icon'
import LocationField from './LocationField'
import { isAmbiguousLocation, makeLocationOptions, resolveLocationInput, type LocationInput } from '../lib/locationSearch'
type Props = { person: Person | null; close: () => void; commit: (p: Person) => void; remove: (id: string) => void }
export default function PersonDialog({ person, close, commit, remove }: Props) {
  const [name, setName] = useState(person?.name ?? '')
  const [origin, setOrigin] = useState<LocationInput>({ value: person?.origin ?? '', mode: person ? 'saved' : 'query' })
  const [home, setHome] = useState<LocationInput>({ value: person?.home ?? '', mode: person ? 'saved' : 'query' })
  const [submitted, setSubmitted] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [locations, setLocations] = useState<ReturnType<typeof makeLocationOptions>>([])
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const nameErrorId = useId()
  const nameError = submitted && !name.trim()
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => { dialog?.close() }
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    setPhase('loading')
    api('location-directory', { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error()
      const { locations } = await response.json()
      if (!Array.isArray(locations)) throw new Error()
      if (!controller.signal.aborted) {
        setLocations(makeLocationOptions(locations))
        setPhase('ready')
      }
    }).catch(() => { if (!controller.signal.aborted) setPhase('error') })
    return () => controller.abort()
  }, [attempt])
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitted(true)
    const missing = !name.trim() ? 'name' : !origin.value.trim() ? 'origin' : !home.value.trim() ? 'home' : null
    if (missing) {
      (event.currentTarget.elements.namedItem(missing) as HTMLInputElement | null)?.focus()
      return
    }
    const ambiguous = isAmbiguousLocation(origin, locations) ? 'origin' :
      isAmbiguousLocation(home, locations) ? 'home' : null
    if (ambiguous) {
      const input = event.currentTarget.elements.namedItem(ambiguous) as HTMLInputElement
      input.focus()
      return
    }
    commit({
      id: person?.id ?? crypto.randomUUID(),
      name: name.trim(),
      origin: resolveLocationInput(origin, locations),
      home: resolveLocationInput(home, locations),
      dates: person?.dates ?? [],
    })
  }
  return <dialog className="edit-dialog participant-dialog" ref={ref} aria-labelledby={titleId}
    onCancel={close} onClick={e => { if (e.target === ref.current) close() }}>
    <form noValidate onSubmit={submit}>
      <div className="dialog-top"><div className="eyebrow"><i />PARTICIPANT PROFILE</div>
        <button type="button" onClick={close} aria-label="닫기"><Icon name="close" /></button>
      </div>
      <h2 id={titleId}>참여자 {person ? '정보 수정' : '추가'}</h2>
      <p>출발지와 귀가 위치를 입력하면 이동 거리를 고려해 장소를 추천해 드려요.</p>
      <label>이름<input autoFocus name="name" maxLength={80} value={name} onChange={e => setName(e.target.value)}
        placeholder="참여자 이름" required aria-invalid={nameError || undefined}
        aria-describedby={nameError ? nameErrorId : undefined} /></label>
      {nameError && <small id={nameErrorId} className="location-status" data-tone="error" role="alert">이름을 입력해 주세요.</small>}
      <LocationField field="origin" input={origin} onChange={setOrigin} locations={locations} phase={phase}
        requiredError={submitted && !origin.value.trim()} />
      <LocationField field="home" input={home} onChange={setHome} locations={locations} phase={phase}
        requiredError={submitted && !home.value.trim()} />
      <div className="location-context"><Icon name="info" size={14} />
        {phase === 'error' ? <><span>추천 위치 목록을 불러오지 못했어요.</span>
          <button type="button" onClick={() => setAttempt(n => n + 1)}>다시 시도</button></> :
          <span>서울·경기·인천의 동네는 대표 지점, 역은 역사 좌표를 사용해요. 실제 집 주소는 필요하지 않아요.</span>}
      </div>
      <div className="dialog-actions">
        {person && <button className="remove" type="button" onClick={() => confirm ? remove(person.id) : setConfirm(true)}>
          {confirm ? '삭제 확인' : '참여자 삭제'}</button>}
        <button type="submit" className="primary">{person ? '변경 사항 저장' : '참여자 등록'}<Icon name="check" size={16} /></button>
      </div>
    </form>
  </dialog>
}
