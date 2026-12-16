import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { dateLabel, type Person, type Ranked } from '../types'
import Icon from './Icon'
import PlaceMap from './PlaceMap'
import VenueDialog, { type Venue } from './VenueDialog'
import '../places.css'
type Props = { people: Person[]; ranked: Ranked[]; saveStatus: string; editLocations: () => void }
export default function Places({ people, ranked, saveStatus, editLocations }: Props) {
  const [date, setDate] = useState(ranked[0]?.date || '')
  const [text, setText] = useState('')
  const [query, setQuery] = useState('')
  const [history, setHistory] = useState<string[]>([])
  const [historyError, setHistoryError] = useState('')
  const [venues, setVenues] = useState<Venue[]>([])
  const [chosen, setChosen] = useState<Venue | null>(null)
  const [phase, setPhase] = useState<'loading' | 'ready' | 'missing_key' | 'provider_error' | 'error'>('loading')
  const [refresh, setRefresh] = useState(0)
  useEffect(() => {
    api('history').then(r => { if (!r.ok) throw Error(); return r.json() })
      .then(d => setHistory(d.queries)).catch(() => setHistoryError('최근 검색어를 불러오지 못했어요.'))
  }, [])
  useEffect(() => {
    if (!date || saveStatus !== '자동 저장됨') return
    const ctl = new AbortController()
    setPhase('loading')
    const qs = new URLSearchParams({ date, q: query })
    api(`recommendations?${qs}`, { signal: ctl.signal }).then(r => {
      if (!r.ok) throw Error()
      return r.json()
    }).then(d => {
      if (ctl.signal.aborted) return
      if (!Array.isArray(d.places)) throw Error()
      setVenues(d.status === 'ok' ? d.places : [])
      setPhase(d.status === 'ok' ? 'ready' : d.status === 'missing_key' ? 'missing_key' : 'provider_error')
    }).catch(() => { if (!ctl.signal.aborted) setPhase('error') })
    return () => ctl.abort()
  }, [date, query, refresh, saveStatus])
  async function search(value: string) {
    const q = value.trim()
    setQuery(q)
    setText(q)
    if (!q) return
    try {
      const r = await api('history', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q }) })
      if (!r.ok) throw Error()
      const data = await r.json()
      setHistory(data.queries)
      setHistoryError('')
    } catch { setHistoryError('검색 기록을 저장하지 못했어요. 다시 검색해 주세요.') }
  }
  return <section className="panel places-view">
    <div className="eyebrow"><i />MEETING PLACES</div>
    <h2>날짜별 장소 추천</h2>
    <p className="places-intro">참석자의 출발지와 귀가 위치에서 이동 거리가 짧은 장소를 찾아보세요.</p>
    <details className="venue-source">
      <summary>장소 정보 출처 · 카카오 로컬</summary>
      <p>서울·경기 소재 음식점, 카페, 공원을 검색해요. 검색된 후보 중 참석자 전체의 이동 거리가 짧은 곳을 최대 3곳 보여드려요.</p>
      <p>장소명·업종·주소·좌표는 카카오 로컬에서 가져오며, 상세 화면에서 해당 장소의 카카오맵 페이지를 열 수 있어요.</p>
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
      {historyError && <p role="alert" className="help">{historyError}</p>}
      <div className="venue-results-heading"><h3>{query ? `‘${query}’ 검색 결과` : '추천 장소'}</h3>
        {query && <button onClick={() => search('')}>검색 초기화</button>}
      </div>
      <div className="sort-guide"><Icon name="route" size={16}/><b>추천 기준</b>
        <span><em>1</em>총 직선거리</span><span><em>2</em>총 예상 시간</span>
        <small>0.1 km 단위로 거리가 같으면 예상 시간이 짧은 순</small></div>
      {phase === 'ready' && saveStatus === '자동 저장됨' && venues[0]?.unresolved?.length > 0 &&
        <div className="location-alert" role="status"><b>위치를 확인하면 추천 순위를 계산할 수 있어요.</b>
          <p>{venues[0].unresolved.join(' / ')}</p><button onClick={editLocations}>참여자 위치 수정하기 →</button></div>}
      {saveStatus === '저장 재시도' ? <p className="empty-msg">최신 위치가 아직 저장되지 않았어요. 상단의 ‘저장 재시도’를 눌러 주세요.</p> :
       phase === 'loading' || saveStatus !== '자동 저장됨' ? <p className="empty-msg" role="status">참석자의 거리와 시간을 비교하고 있어요…</p> :
        phase === 'missing_key' ? <div className="place-connection" role="status">
          <Icon name="pin" size={22}/><div><b>장소 검색 연결이 필요해요</b>
            <p>앱 관리자가 서버에 카카오 로컬 REST API 키를 설정하면 서울·경기의 실제 장소를 추천받을 수 있어요.</p>
            <button onClick={() => setRefresh(n => n + 1)}>연결 다시 확인</button></div></div> :
        phase === 'provider_error' || phase === 'error' ? <div className="empty-msg" role="alert">
          {phase === 'provider_error' ? '카카오 장소 검색에 실패했어요. 잠시 후 다시 시도해 주세요.' : '서버에서 추천 결과를 불러오지 못했어요.'}{' '}
          <button onClick={() => setRefresh(n => n + 1)}>다시 시도</button></div> :
        venues.length === 0 ? <p className="empty-msg" role="status">조건에 맞는 서울·경기 장소가 없어요. 다른 지역이나 키워드를 입력해 주세요.</p> :
        <div className="venue-results"><div className="venue-list">{venues.map((v, i) =>
          <button key={v.id} className="venue-card" onClick={() => setChosen(v)}>
            <span className="venue-num">{i + 1}</span><div><small className="venue-category">{v.category}</small>
              <strong>{v.name}</strong><p>{v.address}</p>
              <div className="travel-metrics"><span><small>총 직선거리</small><b>{v.distance == null ? '좌표 확인 필요' : `${v.distance.toFixed(1)} km`}</b></span>
                <span><small>총 예상 시간</small><b>{v.minutes == null ? '시간 확인 불가' : `약 ${v.minutes}분`}</b></span></div>
              <span className="venue-provider">출처 · 카카오 로컬</span></div><Icon name="right" size={14} />
          </button>)}</div><PlaceMap venues={venues} onSelect={setChosen} /></div>}
    </>}
    {chosen && <VenueDialog venue={chosen} date={date} attendees={people.filter(p => p.dates.includes(date))}
      close={() => setChosen(null)} />}
  </section>
}
