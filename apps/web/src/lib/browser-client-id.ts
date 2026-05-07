const BROWSER_CLIENT_ID_KEY = "vibe_work_browser_client_id"

export function getBrowserClientId() {
  const existing = window.sessionStorage.getItem(BROWSER_CLIENT_ID_KEY)
  if (existing) {
    return existing
  }

  const id = `browser_${crypto.randomUUID()}`
  window.sessionStorage.setItem(BROWSER_CLIENT_ID_KEY, id)
  return id
}
