import { useEffect, useState } from 'react'
import { loadDirectory } from '../lib/directory'
import { recommend, webLoader } from '../lib/placeSearch'
import { dateLabel, type Person, type Ranked } from '../types'
import Icon from './Icon'
import PlaceMap from './PlaceMap'
import VenueDialog, { type Venue } from './VenueDialog'
import '../places.css'
type Props = { people: Person[]; ranked: Ranked[]; editLocations: () => void }
const HISTORY = 'moilnal.searches'
function readHistory(): string[] {
  try { const v = JSON.parse(localStorage.getItem(HISTORY) ?? '[]'); return Array.isArray(v) ? v.filter(q => typeof q === 'string') : [] } catch { return [] }
}
export default function Places({ people, ranked, editLocations }: Props) {
  const [date, setDate] = useState(ranked[0]?.date || '')
  const [text, setText] = useState('')
  const [query, setQuery] = useState('')
  const [history, setHistory] = useState(readHistory)
  const [unresolved, setUnresolved] = useState<string[]>([])
  const [venues, setVenues] = useState<Venue[]>([])
  const [chosen, setChosen] = useState<Venue | null>(null)
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading')
  const [refresh, setRefresh] = useState(0)
  useEffect(() => { if (!ranked.some(r => r.date === date)) setDate(ranked[0]?.date || '') }, [ranked, date])
  useEffect(() => {
    if (!date) return
    let live = true
    setPhase('loading')
    loadDirectory().then(d => recommend(people, date, query, d.locations, d.index, webLoader)).then(result => {
      if (!live) return
      setVenues(result.places)
      setUnresolved(result.unresolved)
      setPhase('ready')
    }).catch(() => { if (live) setPhase('error') })
    return () => { live = false }
  }, [date, query, refresh, people])
  function search(value: string) {
    const q = value.trim().replace(/\s+/g, ' ')
    setQuery(q)
    setText(q)
    if (!q) return
    const next = [q, ...history.filter(h => h !== q)].slice(0, 20)
    setHistory(next)
    try { localStorage.setItem(HISTORY, JSON.stringify(next)) } catch { /* 기록 없이도 검색은 된다 */ }
  }
  return <section className="panel places-view">
    <div className="eyebrow"><i />MEETING PLACES</div>
    <h2>날짜별 장소 추천</h2>
    <p className="places-intro">참석자의 출발지와 귀가 위치에서 이동 거리가 짧은 장소를 찾아보세요.</p>
    <details className="venue-source">
      <summary>장소 정보 출처 · 공공데이터·OpenStreetMap</summary>
      <p>서울·경기의 음식점, 카페, 공원을 검색해요. 조건에 맞는 곳 중 참석자 전체의 이동 거리가 짧은 곳을 최대 3곳 보여드려요.</p>
      <p>음식점·카페는 소상공인시장진흥공단 상가(상권)정보(2026년 9월 기준), 공원은 © OpenStreetMap contributors 자료예요.
        실시간 정보가 아니어서 새로 생기거나 문을 닫은 곳이 다를 수 있으니, 상세 화면의 지도 링크에서 영업 여부를 확인해 주세요.</p>
    </details>
    {!ranked.length ? <p className="empty-msg">참여자·날짜 설정에서 참석 가능 여부를 먼저 체크해 주세요.</p> : <>
      <nav className="venue-dates" aria-label="추천 날짜 선택">{ranked.map((r, i) =>
        <button key={r.date} aria-pressed={r.date === date} onClick={() => setDate(r.date)}>
          <small>TOP {i + 1}</small><b>{dateLabel(r.date)}</b><span>{r.count}명 가능</span>
        </button>)}</nav>
      <form className="venue-search" onSubmit={e => { e.preventDefault(); search(text) }}>
        <input type="search" value={text} maxLength={120} onChange={e => setText(e.target.value)}
          aria-label="지역 또는 장소 키워드" placeholder="지역이나 키워드로 검색하세요. 예: 성수 카페, 공원" />
        <button className="primary" type="submit">장소 검색</button>
      </form>
      {history.length > 0 && <div className="query-history"><Icon name="clock" size={14} /><span>최근 검색</span>
        {history.slice(0, 5).map(q => <button onClick={() => search(q)} key={q}>{q}</button>)}
      </div>}
      <div className="venue-results-heading"><h3>{query ? `‘${query}’ 검색 결과` : '추천 장소'}</h3>
        {query && <button onClick={() => search('')}>검색 초기화</button>}
      </div>
      <div className="sort-guide"><Icon name="route" size={16}/><b>추천 기준</b>
        <span><em>1</em>총 직선거리</span><span><em>2</em>총 예상 시간</span>
        <small>0.1 km 단위로 거리가 같으면 예상 시간이 짧은 순</small></div>
      {phase === 'ready' && unresolved.length > 0 &&
        <div className="location-alert" role="status"><b>위치를 확인하면 추천 순위를 계산할 수 있어요.</b>
          <p>{unresolved.join(' / ')}</p><button onClick={editLocations}>참여자 위치 수정하기 →</button></div>}
      {phase === 'loading' ? <p className="empty-msg" role="status">참석자의 거리와 시간을 비교하고 있어요…</p> :
        phase === 'error' ? <div className="empty-msg" role="alert">장소 자료를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.{' '}
          <button onClick={() => setRefresh(n => n + 1)}>다시 시도</button></div> :
        venues.length === 0 ? <p className="empty-msg" role="status">조건에 맞는 서울·경기 장소가 없어요. 다른 지역이나 키워드를 입력해 주세요.</p> :
        <div className="venue-results"><div className="venue-list">{venues.map((v, i) =>
          <button key={v.id} className="venue-card" onClick={() => setChosen(v)}>
            <span className="venue-num">{i + 1}</span><div><small className="venue-category">{v.category}</small>
              <strong>{v.name}</strong><p>{v.address}</p>
              <div className="travel-metrics"><span><small>총 직선거리</small><b>{v.distance == null ? '좌표 확인 필요' : `${v.distance.toFixed(1)} km`}</b></span>
                <span><small>총 예상 시간</small><b>{v.minutes == null ? '시간 확인 불가' : `약 ${v.minutes}분`}</b></span></div>
              <span className="venue-provider">출처 · {v.kind === '공원' ? 'OpenStreetMap' : '소상공인시장진흥공단'}</span></div><Icon name="right" size={14} />
          </button>)}</div><PlaceMap venues={venues} onSelect={setChosen} /></div>}
    </>}
    {chosen && <VenueDialog venue={chosen} date={date} attendees={people.filter(p => p.dates.includes(date))}
      close={() => setChosen(null)} />}
  </section>
}
