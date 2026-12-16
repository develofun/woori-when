import { useCallback, useEffect, useState } from 'react'
import { savePeople, watchMeetings, watchPeople, type Meeting } from './store'
import { clampDate, keyOf, type Person, type Plan } from '../types'
const CURRENT = 'moilnal.meeting'
const remember = (key: string, value: string) => { try { localStorage.setItem(key, value) } catch { /* 저장 공간을 못 쓰는 브라우저 */ } }
const recall = (key: string) => { try { return localStorage.getItem(key) } catch { return null } }
export function usePlan() {
  const [meetings, setMeetings] = useState<Meeting[] | null>(null)
  const [current, setCurrent] = useState(() => recall(CURRENT) ?? '')
  const [people, setPeople] = useState<{ id: string; rows: Person[] } | null>(null)
  const [sync, setSync] = useState({ pending: false, cached: true })
  const [selected, setSelected] = useState(() => keyOf(new Date()))
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const meeting = meetings?.find(m => m.id === current) ?? meetings?.[0] ?? null
  const id = meeting?.id
  useEffect(() => {
    setError('')
    return watchMeetings(setMeetings, () => setError('모임을 불러오지 못했어요.'))
  }, [attempt])
  useEffect(() => {
    if (!id) return
    return watchPeople(id, (rows, state) => { setPeople({ id, rows }); setSync(state); setError('') },
      () => setError('참여자를 불러오지 못했어요.'))
  }, [id, attempt])
  const switchTo = useCallback((next: string) => { remember(CURRENT, next); setCurrent(next) }, [])
  const plan: Plan | null = id && people?.id === id ? { people: people.rows, selected: clampDate(selected, meeting.range), range: meeting.range } : null
  function update(next: Plan) {
    if (!plan || !id) return
    setSelected(next.selected)
    if (next.people !== plan.people) {
      savePeople(id, plan.people, next.people).catch(() => setError('변경한 내용을 저장하지 못했어요. 다시 시도해 주세요.'))
    }
  }
  const status = error ? '연결 확인 필요' : !meetings ? '불러오는 중' : !meeting ? '시작 전' :
    sync.pending ? (navigator.onLine ? '저장 중' : '오프라인 · 연결되면 저장') : sync.cached ? '오프라인' : '자동 저장됨'
  return { meetings, meeting, plan, update, status, error, switchTo, retry: () => setAttempt(n => n + 1) }
}
