// 토큰은 # 뒤에 둔다. GitHub Pages에서 새로고침해도 열리고, 웹 서버 기록에 남지 않는다.
export type Route = { page: 'home' } | { page: 'apply' | 'manage'; token: string }
function parse(): Route {
  const match = window.location.hash.match(/^#\/(apply|manage)\/([\w-]*)\/?$/)
  return match ? { page: match[1] as 'apply' | 'manage', token: match[2] } : { page: 'home' }
}
export const route = parse()
const here = () => window.location.origin + import.meta.env.BASE_URL
export const applyLink = (token: string) => `${here()}#/apply/${token}`
export const manageLink = (key: string) => `${here()}#/manage/${key}`
export const clearRoute = () => history.replaceState(null, '', import.meta.env.BASE_URL)
window.addEventListener('hashchange', () => window.location.reload())
