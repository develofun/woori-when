import type { DateRange } from '../types'
export const validRange = ({ from, to }: DateRange) => !from || !to || from <= to
/** 일정을 받을 기간. 둘 다 비우면 제한하지 않는다. */
export default function RangeFields({ value, onChange }: { value: DateRange; onChange: (r: DateRange) => void }) {
  const { from, to } = value
  return <fieldset className="range-fields">
    <legend>일정을 받을 기간 <small>선택</small></legend>
    <div><input type="date" aria-label="시작일" value={from} max={to || '9999-12-31'} onChange={e => onChange({ from: e.target.value, to })}/>
      <span>~</span><input type="date" aria-label="종료일" value={to} min={from || undefined} max="9999-12-31" onChange={e => onChange({ from, to: e.target.value })}/></div>
    {validRange(value) ? <small>{from || to ? <>이 기간의 날짜만 선택할 수 있어요. <button type="button" onClick={() => onChange({ from: '', to: '' })}>제한 없애기</button></>
      : '비워 두면 모든 날짜를 선택할 수 있어요.'}</small> : <small className="range-warning" role="alert">종료일을 시작일 이후로 골라 주세요.</small>}
  </fieldset>
}
