try {
  if (location.pathname === '/' && (sessionStorage.getItem('virtue.refresh') || localStorage.getItem('virtue.refresh'))) {
    location.replace('/inicio')
  }
} catch {
}
