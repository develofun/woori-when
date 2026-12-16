import { useEffect, useRef } from 'react'
import Icon from './Icon'
import { dateLabel, type Person } from '../types'
export interface Venue {
  id: string
  name: string
  address: string
  category: string
  lat: number
  lng: number
  distance: number | null
  minutes: number | null
  unresolved: string[]
  url: string
}
type Props = {
  venue: Venue
  date: string
  attendees: Person[]
  close: () => void
}
export default function VenueDialog({ venue, date, attendees, close }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} className="edit-dialog venue-dialog" aria-labelledby="venue-title"
      onCancel={close} onClick={e => { if (e.target === ref.current) close() }}>
      <div className="dialog-top">
        <div className="eyebrow"><i />PLACE DETAILS</div>
        <button onClick={close} aria-label="닫기"><Icon name="close" /></button>
      </div>
      <small className="venue-category">{venue.category}</small>
      <h2 id="venue-title">{venue.name}</h2>
      <p><Icon name="pin" size={15} /> {venue.address}</p>
      <dl className="venue-facts">
        <dt>모임 날짜</dt><dd>{dateLabel(date)}</dd>
        <dt>참석 가능</dt><dd>{attendees.map(p => p.name).join(', ')}</dd>
        <dt>총 직선거리</dt>
        <dd>{venue.distance == null ? '위치 좌표 확인 필요' : `약 ${venue.distance.toFixed(1)} km`}</dd>
        <dt>총 예상 시간</dt><dd>{venue.minutes == null ? '시간 확인 불가' : `약 ${venue.minutes}분`}</dd>
        <dt>장소 정보 출처</dt><dd>카카오 로컬</dd>
      </dl>
      <p className="distance-help">참석자마다 출발지 → 모임 장소 → 귀가 위치의 두 구간을 더한 합계입니다.
        동·마을은 대표 지점을 사용합니다. 시간은 도보와 지하철 경로를 기준으로 한 추정치로, 실시간 열차 운행은 반영하지 않습니다.</p>
      <div className="dialog-actions"><a className="primary" href={venue.url}
        target="_blank" rel="noopener noreferrer">
        카카오맵에서 장소 보기<Icon name="arrow" size={16} />
      </a></div>
    </dialog>
  )
}
