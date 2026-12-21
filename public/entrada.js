// Whoever has a session in this browser goes to their own area, never the site first (015 R-1112). The keys
// are those of src/session/session.ts; src/site/entrada.test.ts holds them together.
try {
  if (location.pathname === '/' && (sessionStorage.getItem('virtue.refresh') || localStorage.getItem('virtue.refresh'))) {
    location.replace('/inicio')
  }
} catch {
  // No storage, no session.
}
