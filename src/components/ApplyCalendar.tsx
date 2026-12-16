import { useId, useState } from 'react'
import Icon from './Icon'
import { inRange, rangeLabel, type DateRange } from '../types'

const weekdays = ['일', '월', '화', '수', '목', '금', '토']
const monthDays = (year: number, month: number) => new Date(Date.UTC(year >= 0 && year < 100 ? year + 400 : year, month, 0)).getUTCDate()
const firstWeekday = (year: number, month: number) => new Date(Date.UTC(year >= 0 && year < 100 ? year + 400 : year, month - 1, 1)).getUTCDay()

export default function ApplyCalendar({ initial, range, dates, onToggle, error }: {
  initial: string; range: DateRange; dates: string[]; onToggle: (date: string) => void; error: boolean
}) {
  const id = useId()
  const [cursor, setCursor] = useState(() => {
    const [year, month] = initial.split('-').map(Number)
    return (year - 1) * 12 + month - 1
  })
  const year = Math.floor(cursor / 12) + 1
  const month = cursor % 12 + 1
  const monthKey = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`
  const offset = firstWeekday(year, month)
  const count = monthDays(year, month)
  return <section className="apply-card apply-calendar" aria-labelledby={`${id}-title`}>
    <div className="apply-card-heading">
      <span className="apply-step">01</span>
      <div><h2 id={`${id}-title`}>가능한 날짜</h2><p>{rangeLabel(range) && <><b>{rangeLabel(range)}</b> 중에서 </>}참석할 수 있는 날을 모두 선택해 주세요.</p></div>
    </div>
    <div className="apply-calendar-body">
      <div className="apply-month">
        <button type="button" aria-label="이전 달" disabled={cursor === 0 || (!!range.from && monthKey <= range.from.slice(0, 7))} onClick={() => setCursor(n => n - 1)}><Icon name="left" size={17} /></button>
        <strong aria-live="polite">{year}년 {month}월</strong>
        <button type="button" aria-label="다음 달" disabled={cursor === 9999 * 12 - 1 || (!!range.to && monthKey >= range.to.slice(0, 7))} onClick={() => setCursor(n => n + 1)}><Icon name="right" size={17} /></button>
      </div>
      <div className="apply-week" aria-hidden="true">{weekdays.map(day => <span key={day}>{day}</span>)}</div>
      <div className="apply-days" id="apply-date-options" role="group" aria-label={`${year}년 ${month}월 날짜 선택`}
        aria-describedby={error ? `${id}-error` : undefined}>
        {Array.from({ length: Math.ceil((offset + count) / 7) * 7 }, (_, i) => {
          const day = i - offset + 1
          if (day < 1 || day > count) return <span key={i} aria-hidden="true" className="apply-day-blank" />
          const date = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
          const selected = dates.includes(date)
          return <button key={date} type="button" disabled={!inRange(date, range)} data-apply-date={date} className={`apply-day weekday-${i % 7}`}
            aria-label={`${year}년 ${month}월 ${day}일 ${weekdays[i % 7]}요일`} aria-pressed={selected}
            onClick={() => onToggle(date)}>{day}{selected && <Icon name="check" size={12} />}</button>
        })}
      </div>
    </div>
    <div className="apply-date-summary">
      <div className="apply-date-count" role="status"><Icon name="calendar" size={16} /> 선택한 날짜 <strong>{dates.length}일</strong></div>
      {error && <p id={`${id}-error`} className="apply-field-error" role="alert">가능한 날짜를 하나 이상 선택해 주세요.</p>}
      {!!dates.length && <ul aria-label="선택한 날짜" className="apply-date-chips">
        {dates.map(date => {
          const [y, m, d] = date.split('-')
          return <li key={date} title={`${y}년 ${Number(m)}월 ${Number(d)}일`}>{y}년 {Number(m)}월 {Number(d)}일</li>
        })}
      </ul>}
    </div>
  </section>
}
