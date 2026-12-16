// 실행: npm run test:rules (Firebase 에뮬레이터, Java 21 이상 필요)
import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore'
const env = await initializeTestEnvironment({ projectId: 'demo-woori-when', firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8085 } })
await env.clearFirestore()
const as = uid => env.authenticatedContext(uid).firestore()
const host = as('host'), guest = as('guest'), other = as('other'), nobody = env.unauthenticatedContext().firestore()
const KEY = 'k'.repeat(32), TOKEN = 't'.repeat(32)
const intro = { title: '모임', description: '' }
const create = (db, uid, extra = {}) => {
  const batch = writeBatch(db)
  batch.set(doc(db, 'meetings/m1'), { ...intro, admins: [uid], invite: null, manageKey: KEY, createdAt: serverTimestamp(), ...extra })
  batch.set(doc(db, `manageKeys/${KEY}`), { meeting: 'm1' })
  return batch.commit()
}
const person = { name: '가', origin: '강남역', home: '사당역', dates: ['2027-01-15'], createdAt: serverTimestamp() }
const answer = { ...person, uid: 'guest', invite: TOKEN }
let n = 0
const ok = async (label, p) => { await assertSucceeds(p).catch(e => { throw Error(`허용돼야 함: ${label} — ${e.message}`) }); n++ }
const no = async (label, p) => { await assertFails(p).catch(() => { throw Error(`막아야 함: ${label}`) }); n++ }

await no('로그인 없이 모임 생성', create(nobody, 'x'))
await no('남을 주최자로 모임 생성', create(other, 'host'))
await ok('모임 생성', create(host, 'host'))
await ok('내 모임 목록', getDocs(query(collection(host, 'meetings'), where('admins', 'array-contains', 'host'))))
await no('모임 전체 목록', getDocs(collection(other, 'meetings')))
await no('남의 모임 읽기', getDoc(doc(guest, 'meetings/m1')))
await no('남의 모임에 초대 만들기', setDoc(doc(other, `invites/${TOKEN}`), { meeting: 'm1', ...intro, selected: '2027-01-15' }))
await no('초대 없이 응답', setDoc(doc(guest, 'meetings/m1/people/a1'), answer))
await ok('초대 만들기', setDoc(doc(host, `invites/${TOKEN}`), { meeting: 'm1', ...intro, selected: '2027-01-15' }))
await ok('초대 보기', getDoc(doc(nobody, `invites/${TOKEN}`)))
await no('초대 목록 훑기', getDocs(collection(guest, 'invites')))
await no('로그인 없이 응답', setDoc(doc(nobody, 'meetings/m1/people/a1'), answer))
await no('남의 이름표로 응답', setDoc(doc(other, 'meetings/m1/people/a1'), answer))
await no('틀린 초대로 응답', setDoc(doc(guest, 'meetings/m1/people/a1'), { ...answer, invite: 'x'.repeat(32) }))
await no('날짜 없는 응답', setDoc(doc(guest, 'meetings/m1/people/a1'), { ...answer, dates: [] }))
await no('너무 긴 이름', setDoc(doc(guest, 'meetings/m1/people/a1'), { ...answer, name: '가'.repeat(81) }))
await no('모르는 항목 추가', setDoc(doc(guest, 'meetings/m1/people/a1'), { ...answer, extra: 1 }))
await ok('응답 제출', setDoc(doc(guest, 'meetings/m1/people/a1'), answer))
await no('같은 응답 덮어쓰기', setDoc(doc(guest, 'meetings/m1/people/a1'), { ...answer, name: '나' }))
await ok('내 응답 확인', getDoc(doc(guest, 'meetings/m1/people/a1')))
await no('남의 응답 읽기', getDoc(doc(other, 'meetings/m1/people/a1')))
await no('참여자가 전체 목록 읽기', getDocs(collection(guest, 'meetings/m1/people')))
await no('참여자가 응답 삭제', deleteDoc(doc(guest, 'meetings/m1/people/a1')))
await ok('주최자가 목록 읽기', getDocs(collection(host, 'meetings/m1/people')))
await ok('주최자가 직접 등록', setDoc(doc(host, 'meetings/m1/people/b1'), { ...person, dates: [] }))
await ok('주최자가 수정', updateDoc(doc(host, 'meetings/m1/people/a1'), { dates: ['2027-01-16'] }))
await no('주최자를 마음대로 바꾸기', updateDoc(doc(host, 'meetings/m1'), { admins: ['other'] }))

const claim = (db, uid, key) => updateDoc(doc(db, 'meetings/m1'), { admins: ['host', ...(uid === 'other' ? ['second'] : []), uid], claim: `${key}:${uid}` })
await no('틀린 관리 키', claim(as('second'), 'second', 'z'.repeat(32)))
await no('키 없이 주최자 되기', updateDoc(doc(as('second'), 'meetings/m1'), { admins: ['host', 'second'] }))
await ok('관리용 링크로 둘째 기기 연결', claim(as('second'), 'second', KEY))
await no('앞 기기의 claim에 얹혀 가기', updateDoc(doc(other, 'meetings/m1'), { admins: ['host', 'second', 'other'] }))
await ok('셋째 기기 연결', claim(other, 'other', KEY))
await ok('둘째 기기에서 목록 읽기', getDocs(collection(as('second'), 'meetings/m1/people')))

const ranged = { title: '모임', description: '', from: '2027-01-10', to: '2027-01-20' }
await no('거꾸로 된 기간', updateDoc(doc(host, 'meetings/m1'), { from: '2027-02-01', to: '2027-01-01' }))
await no('날짜가 아닌 기간', updateDoc(doc(host, 'meetings/m1'), { from: '내일' }))
await ok('모임 기간 정하기', updateDoc(doc(host, 'meetings/m1'), ranged))
await ok('초대에 기간 반영', updateDoc(doc(host, `invites/${TOKEN}`), ranged))
await no('기간보다 이른 응답', setDoc(doc(guest, 'meetings/m1/people/r1'), { ...answer, dates: ['2027-01-09', '2027-01-15'] }))
await no('기간보다 늦은 응답', setDoc(doc(guest, 'meetings/m1/people/r1'), { ...answer, dates: ['2027-01-15', '2027-01-21'] }))
await ok('기간 안 응답', setDoc(doc(guest, 'meetings/m1/people/r1'), { ...answer, dates: ['2027-01-10', '2027-01-20'] }))
await ok('종료일만 정하기', updateDoc(doc(host, `invites/${TOKEN}`), { from: '' }))
await ok('시작 제한이 없을 때 이른 응답', setDoc(doc(guest, 'meetings/m1/people/r2'), { ...answer, dates: ['2027-01-01'] }))
await ok('기간 응답 정리', deleteDoc(doc(host, 'meetings/m1/people/r1')))
await ok('기간 응답 정리 2', deleteDoc(doc(host, 'meetings/m1/people/r2')))

await ok('초대 폐기', deleteDoc(doc(host, `invites/${TOKEN}`)))
await no('폐기 후 응답', setDoc(doc(guest, 'meetings/m1/people/a2'), answer))
await no('참여자가 모임 삭제', deleteDoc(doc(guest, 'meetings/m1')))
await ok('참여자 삭제', deleteDoc(doc(host, 'meetings/m1/people/a1')))
const last = writeBatch(host); last.delete(doc(host, `manageKeys/${KEY}`)); last.delete(doc(host, 'meetings/m1'))
await ok('모임 삭제', last.commit())
console.log(`접근 규칙 ${n}건 통과`)
await env.cleanup()
