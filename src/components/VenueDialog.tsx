import { useEffect, useRef } from 'react'
import Icon from './Icon'
import { dateLabel, type Person } from '../types'
import type { Candidate } from '../lib/placeSearch'
import type { Ranking } from '../lib/recommend'
export type Venue = Ranking<Candidate>
type Props = {
  venue: Venue
  date: string
  attendees: Person[]
  close: () => void
}
export default function VenueDialog({ venue, date, attendees, close }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  const district = venue.address.split(' ').find(w => /[구군]$/.test(w)) ?? venue.address.split(' ')[1] ?? ''
  const term = encodeURIComponent(`${district} ${venue.name}`.trim())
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
        <dt>장소 정보 출처</dt><dd>{venue.kind === '공원' ? '© OpenStreetMap contributors' : '소상공인시장진흥공단 상가정보'}</dd>
      </dl>
      <p className="distance-help">참석자마다 출발지 → 모임 장소 → 귀가 위치의 두 구간을 더한 합계입니다.
        동·마을은 대표 지점을 사용합니다. 시간은 도보와 지하철 경로를 기준으로 한 추정치로, 실시간 열차 운행은 반영하지 않습니다.</p>
      <div className="dialog-actions venue-links">
        <a href={`https://map.naver.com/p/search/${term}`} target="_blank" rel="noopener noreferrer">네이버지도에서 찾기</a>
        <a className="primary" href={`https://map.kakao.com/link/search/${term}`} target="_blank" rel="noopener noreferrer">
          카카오맵에서 찾기<Icon name="arrow" size={16} /></a>
      </div>
    </dialog>
  )
}
