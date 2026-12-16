// Firestore 읽기·쓰기를 한곳에 모은다.
import { arrayUnion, collection, deleteDoc, doc, getDoc, getDocs, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where, writeBatch,
  type DocumentData } from 'firebase/firestore'
import { auth, db, ensureUser } from './firebase'
import type { DateRange, Person } from '../types'

export type Meeting = { id: string; title: string; description: string; invite: string | null; manageKey: string; createdAt: number; range: DateRange }
export type Invite = { meeting: string; title: string; description: string; selected: string; range: DateRange }
const secret = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(24))
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_')
}
const str = (v: unknown) => typeof v === 'string' ? v : ''
const millis = (v: unknown) => (v as { toMillis?: () => number })?.toMillis?.() ?? 0
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  Number.isFinite(+new Date(v + 'T00:00:00Z')) && new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) === v
const readRange = (v: DocumentData): DateRange => ({ from: isDate(v.from) ? v.from : '', to: isDate(v.to) ? v.to : '' })
const fields = (p: Person) => ({ name: p.name, origin: p.origin, home: p.home, dates: p.dates })
const people = (id: string) => collection(db, 'meetings', id, 'people')

/** 이 기기가 관리하는 모임 목록. 로그인한 적이 없으면 빈 목록을 준다(계정을 만들지 않는다). */
export function watchMeetings(next: (m: Meeting[]) => void, fail: (e: Error) => void) {
  let stop = () => {}
  const off = auth.onAuthStateChanged(user => {
    stop()
    if (!user) { next([]); return }
    stop = onSnapshot(query(collection(db, 'meetings'), where('admins', 'array-contains', user.uid)), snapshot => {
      // 빈 캐시만 보고 '모임 없음'으로 판단하지 않는다.
      if (snapshot.empty && snapshot.metadata.fromCache && navigator.onLine) return
      // 서버에 저장되기 전(createdAt 없음)에는 참여자 목록을 읽을 권한이 없어 아직 보여 주지 않는다.
      next(snapshot.docs.filter(d => d.data().createdAt).map(d => {
        const v = d.data()
        return { id: d.id, title: str(v.title), description: str(v.description), invite: str(v.invite) || null,
          manageKey: str(v.manageKey), createdAt: millis(v.createdAt), range: readRange(v) }
      }).sort((a, b) => b.createdAt - a.createdAt))
    }, fail)
  })
  return () => { off(); stop() }
}
export function watchPeople(id: string, next: (p: Person[], state: { pending: boolean; cached: boolean }) => void, fail: (e: Error) => void) {
  return onSnapshot(people(id), { includeMetadataChanges: true }, snapshot => {
    const rows = snapshot.docs.map(d => {
      const v: DocumentData = d.data({ serverTimestamps: 'estimate' })
      return { at: millis(v.createdAt), person: { id: d.id, name: str(v.name), origin: str(v.origin), home: str(v.home),
        dates: Array.isArray(v.dates) ? [...new Set(v.dates.filter(isDate))].sort() : [] } }
    }).sort((a, b) => a.at - b.at || (a.person.id < b.person.id ? -1 : 1))
    next(rows.map(r => r.person), { pending: snapshot.metadata.hasPendingWrites, cached: snapshot.metadata.fromCache })
  }, fail)
}
export async function createMeeting(title: string, description: string, range: DateRange) {
  const user = await ensureUser()
  const ref = doc(collection(db, 'meetings'))
  const manageKey = secret()
  const batch = writeBatch(db)
  batch.set(ref, { title, description, ...range, admins: [user.uid], invite: null, manageKey, createdAt: serverTimestamp() })
  batch.set(doc(db, 'manageKeys', manageKey), { meeting: ref.id })
  await batch.commit()
  return ref.id
}
export async function editMeeting(m: Meeting, title: string, description: string, range: DateRange) {
  const batch = writeBatch(db)
  batch.update(doc(db, 'meetings', m.id), { title, description, ...range })
  if (m.invite) batch.update(doc(db, 'invites', m.invite), { title, description, ...range })
  await batch.commit()
}
export async function createInvite(m: Meeting, selected: string) {
  const token = secret()
  const batch = writeBatch(db)
  batch.set(doc(db, 'invites', token), { meeting: m.id, title: m.title, description: m.description, selected, ...m.range })
  batch.update(doc(db, 'meetings', m.id), { invite: token })
  await batch.commit()
}
export async function revokeInvite(m: Meeting) {
  if (!m.invite) return
  const batch = writeBatch(db)
  batch.delete(doc(db, 'invites', m.invite))
  batch.update(doc(db, 'meetings', m.id), { invite: null })
  await batch.commit()
}
export async function removeMeeting(m: Meeting) {
  // 먼저 초대를 닫아 지우는 동안 새 응답이 들어오지 않게 한다.
  await revokeInvite(m)
  const { docs } = await getDocs(people(m.id))
  for (let i = 0; i < docs.length; i += 10) {
    const batch = writeBatch(db)
    docs.slice(i, i + 10).forEach(d => batch.delete(d.ref))
    await batch.commit()
  }
  const batch = writeBatch(db)
  batch.delete(doc(db, 'manageKeys', m.manageKey))
  batch.delete(doc(db, 'meetings', m.id))
  await batch.commit()
}
/** 바뀐 참여자만 저장한다. 오프라인이면 기기에 쌓였다가 연결되면 전송된다. */
export function savePeople(id: string, before: Person[], after: Person[]) {
  const jobs: Promise<void>[] = []
  for (const person of after) {
    const old = before.find(p => p.id === person.id)
    if (!old) jobs.push(setDoc(doc(people(id), person.id), { ...fields(person), createdAt: serverTimestamp() }))
    else if (old !== person) jobs.push(updateDoc(doc(people(id), person.id), fields(person)))
  }
  for (const person of before) if (!after.some(p => p.id === person.id)) jobs.push(deleteDoc(doc(people(id), person.id)))
  return Promise.all(jobs)
}
export async function claimMeeting(key: string) {
  const user = await ensureUser()
  const found = await getDoc(doc(db, 'manageKeys', key))
  if (!found.exists()) return null
  const id = str(found.data().meeting)
  const ref = doc(db, 'meetings', id)
  try {
    if ((await getDoc(ref)).exists()) return id // 이미 관리 중인 기기
  } catch { /* 아직 권한이 없으면 아래에서 추가 */ }
  await updateDoc(ref, { admins: arrayUnion(user.uid), claim: `${key}:${user.uid}` })
  return id
}
export async function readInvite(token: string): Promise<Invite | null> {
  const found = await getDoc(doc(db, 'invites', token))
  if (!found.exists()) return null
  const v = found.data()
  return { meeting: str(v.meeting), title: str(v.title), description: str(v.description), selected: isDate(v.selected) ? v.selected : '', range: readRange(v) }
}
export type Application = { requestId: string; name: string; origin: string; home: string; dates: string[] }
/** 같은 requestId로 다시 보내도 한 번만 저장된다. */
export async function submitApplication(token: string, meeting: string, a: Application): Promise<'accepted' | 'invalid'> {
  const user = await ensureUser()
  const ref = doc(people(meeting), a.requestId)
  try {
    await setDoc(ref, { name: a.name, origin: a.origin, home: a.home, dates: a.dates, uid: user.uid, invite: token, createdAt: serverTimestamp() })
    return 'accepted'
  } catch (error) {
    if ((error as { code?: string }).code !== 'permission-denied') throw error
    // 앞선 시도가 이미 저장됐다면 수정으로 취급되어 거부된다. 내 응답이 있으면 접수된 것이다.
    const saved = await getDoc(ref).then(d => d.exists(), () => false)
    return saved ? 'accepted' : 'invalid'
  }
}
