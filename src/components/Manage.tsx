import { useEffect, useState } from 'react'
import { claimMeeting } from '../lib/store'
import { clearRoute } from '../lib/route'
import { Header } from './Shell'
/** 관리용 링크를 열면 이 기기에서도 모임을 관리할 수 있게 한다. */
export default function Manage({ token, done }: { token: string; done: (id: string) => void }) {
  const [message, setMessage] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let live = true
    setMessage('')
    claimMeeting(token).then(id => {
      if (!live) return
      if (id) { clearRoute(); done(id) } else setMessage('사용할 수 없는 관리용 링크예요. 모임이 삭제됐을 수 있어요.')
    }).catch(() => { if (live) setMessage('모임을 연결하지 못했어요. 인터넷 연결을 확인해 주세요.') })
    return () => { live = false }
  }, [token, attempt])
  return <><Header status="모임 연결"/><main className="workspace"><section className="panel waiting" role="status">
    {message || '이 기기에 모임을 연결하고 있어요…'}
    {message && <div><button onClick={() => setAttempt(n => n + 1)}>다시 시도</button> <button onClick={() => { clearRoute(); done('') }}>처음 화면으로</button></div>}
  </section></main></>
}
