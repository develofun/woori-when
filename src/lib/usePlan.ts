import { useEffect, useRef, useState } from 'react'
import { api } from './api'
import type { Person, Plan } from '../types'

type Changes = { upserts: Person[]; removed: string[]; selected?: string }
let opening: Promise<Response> | undefined
function openSession() {
  // StrictMode and concurrent mounts must not start two first-owner claims.
  return opening ??= api('host/session', { method: 'POST' }).finally(() => { opening = undefined })
}
export function usePlan() {
  const [plan, setPlan] = useState<Plan | null>(null)
  const [status, setStatus] = useState('불러오는 중')
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const queue = useRef<Changes[]>([])
  const revision = useRef(0)
  const writing = useRef(false)
  useEffect(() => {
    let live = true
    let reading = false
    let timer: ReturnType<typeof setInterval> | undefined
    async function refresh() {
      if (!live || reading || writing.current || queue.current.length) return
      reading = true
      const version = revision.current
      try {
        const r = await api('state', { cache: 'no-store' })
        if (!r.ok) throw Error()
        const next: Plan = await r.json()
        if (!live || revision.current !== version || writing.current) return
        setPlan(previous => JSON.stringify(previous) === JSON.stringify(next) ? previous : next)
        setStatus('자동 저장됨')
        setError('')
      } catch {
        if (live && version === revision.current) {
          setStatus('연결 확인 필요')
          setError('일정을 불러오지 못했어요.')
        }
      } finally { reading = false }
    }
    async function start() {
      try {
        const r = await openSession()
        if (!live) return
        if (!r.ok) throw Error(r.status === 403 ? '이 모임을 관리하는 브라우저에서 열어 주세요.' : '연결하지 못했어요.')
        await refresh()
        if (live) timer = setInterval(() => { if (!document.hidden) void refresh() }, 2000)
      } catch (e) {
        if (live) { setError(e instanceof Error ? e.message : '연결하지 못했어요.'); setStatus('연결 확인 필요') }
      }
    }
    void start()
    window.addEventListener('focus', refresh)
    return () => { live = false; clearInterval(timer); window.removeEventListener('focus', refresh) }
  }, [attempt])
  async function save() {
    if (writing.current) return
    writing.current = true
    while (queue.current.length) {
      setStatus('저장 중')
      try {
        const response = await api('state', { method: 'PATCH', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(queue.current[0]) })
        if (!response.ok) throw Error()
        const next: Plan = await response.json()
        queue.current.shift()
        if (!queue.current.length) { setPlan(next); setStatus('자동 저장됨') }
      } catch { setStatus('저장 재시도'); break }
    }
    writing.current = false
  }
  function update(next: Plan) {
    if (!plan) return
    revision.current++
    queue.current.push({ upserts: next.people.filter(p => p !== plan.people.find(v => v.id === p.id)),
      removed: plan.people.filter(p => !next.people.some(v => v.id === p.id)).map(p => p.id),
      ...(next.selected !== plan.selected ? { selected: next.selected } : {}) })
    setPlan(next)
    void save()
  }
  return { plan, update, status, error, retry: () => queue.current.length ? save() : setAttempt(n => n + 1) }
}
