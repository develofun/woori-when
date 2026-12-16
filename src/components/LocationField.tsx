import { useEffect, useId, useMemo, useState, type KeyboardEvent } from 'react'
import Icon from './Icon'
import { locationDisplayName, locationInputText, locationSuggestions, matchLocation, type Location, type LocationInput } from '../lib/locationSearch'
type Props = {
  field: 'origin' | 'home'
  input: LocationInput
  onChange: (input: LocationInput) => void
  locations: Location[]
  phase: 'loading' | 'ready' | 'error'
  requiredError: boolean
}
export default function LocationField({ field, input, onChange, locations, phase, requiredError }: Props) {
  const id = useId()
  const listId = `${id}-list`
  const statusId = `${id}-status`
  const label = field === 'origin' ? '출발지' : '귀가 위치'
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const { key, match, aliases } = matchLocation(input.value, locations)
  const results = useMemo(() => locationSuggestions(input.value, locations), [input.value, locations])
  const [limit, setLimit] = useState(24)
  const visible = results.slice(0, limit)
  const hasConfirmedValue = match && (input.mode === 'saved' || match.key === key)
  const expanded = open && results.length > 0 && (!hasConfirmedValue || active >= 0)
  const activeId = expanded && results[active] ? `${listId}-${active}` : undefined
  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' })
  }, [activeId])
  function dismiss() {
    setOpen(false)
    setActive(-1)
  }
  function choose({ place, needsQualifier }: typeof results[number]) {
    if (needsQualifier) return
    onChange({ value: place.full, mode: 'saved' })
    dismiss()
  }
  function handleKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && results.length) {
      event.preventDefault()
      setOpen(true)
      if (event.key === 'ArrowDown' && active + 1 >= limit) setLimit(n => n + 24)
      if (event.key === 'ArrowUp' && active < 0) setLimit(results.length)
      setActive(i => event.key === 'ArrowDown' ? Math.min(i + 1, results.length - 1) : i < 0 ? results.length - 1 : Math.max(0, i - 1))
    } else if (event.key === 'Enter' && expanded && results[active]) {
      event.preventDefault()
      choose(results[active])
    } else if (event.key === 'Escape' && expanded) {
      event.preventDefault()
      dismiss()
    }
  }
  const tone = requiredError ? 'error' : !key || phase !== 'ready' ? 'neutral' : match?.located ? 'confirmed' : 'warning'
  const status = requiredError ? `${label}를 입력해 주세요.` :
    phase === 'loading' ? '추천 위치를 불러오는 중이에요.' :
      phase === 'error' ? '추천 목록 없이도 직접 입력할 수 있어요.' :
        !key ? '동명이 있는 곳은 시·군·구나 노선을 함께 입력하세요.' :
          match ? !match.located ? '등록된 지명이지만 좌표가 없어 거리 계산에서 사용할 수 없어요.' :
            `${match.kind === '역' ? '역 위치' : '지역 대표 지점'} 사용 · ${locationDisplayName(match)}` :
            results.some(result => result.needsQualifier) ? '동명이역은 시·군·구나 노선을 검색어에 함께 입력해야 선택할 수 있어요.' :
              aliases.length > 1 ? '같은 이름이 여러 곳이에요. 시·군·구를 확인하고 선택해 주세요.' :
                results.length ? '거리 계산에 사용하려면 추천 목록에서 정확한 위치를 선택해 주세요.' :
                '목록에 없는 위치예요. 저장할 수 있지만 거리 계산에는 사용할 수 없어요.'
  return <div className="location-field">
    <label htmlFor={id}>{label}</label>
    <div className="location-control">
      <Icon name="pin" size={16} />
      <input id={id} name={field} type="text" role="combobox" autoComplete="off" spellCheck={false}
        aria-autocomplete="list" aria-expanded={expanded} aria-controls={expanded ? listId : undefined}
        aria-activedescendant={activeId} aria-describedby={statusId} aria-invalid={requiredError || undefined}
        required maxLength={160} value={locationInputText(input, match)}
        placeholder={field === 'origin' ? '역 또는 동네 검색 · 예: 수원역' : '역 또는 동네 검색 · 예: 인천시청역'}
        onChange={e => { onChange({ value: e.target.value, mode: 'query' }); setOpen(true); setActive(-1); setLimit(24) }}
        onFocus={() => setOpen(!match)} onClick={() => setOpen(true)} onBlur={dismiss} onKeyDown={handleKey} />
      {expanded && <ul className={`location-options${field === 'home' ? ' location-options-up' : ''}`} id={listId}
        onScroll={e => { const el = e.currentTarget; if (el.scrollTop + el.clientHeight >= el.scrollHeight - 16) setLimit(n => n + 24) }}
        role="listbox" aria-label={`${label} 추천 위치`}>
        {visible.map((result, i) => { const { place, needsQualifier } = result; return <li id={`${listId}-${i}`} key={place.full} role="option"
          aria-disabled={needsQualifier || undefined} aria-selected={!needsQualifier && active === i}
          aria-describedby={needsQualifier ? statusId : undefined}
          style={needsQualifier ? { opacity: 0.65, cursor: 'not-allowed' } : undefined}
          onMouseDown={e => e.preventDefault()} onClick={() => choose(result)}>
          <span className="location-option-name"><strong>{place.kind === '역' ? locationDisplayName(place) : place.name}</strong>
            {place.kind !== '역' && <small>{place.area}{place.lines?.length ? ` · ${place.lines.join(' · ')}` : ''}</small>}</span>
          {place.kind !== '역' && <span className="location-kind">{place.kind}</span>}
        </li> })}
      </ul>}
    </div>
    <small id={statusId} className="location-status" data-tone={tone} aria-live="polite">
      {tone === 'confirmed' && <Icon name="check" size={13} />}
      {(tone === 'warning' || tone === 'error') && <Icon name="info" size={13} />}
      {status}
    </small>
  </div>
}
