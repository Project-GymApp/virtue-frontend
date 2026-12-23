export function isAdult(birthDate: string, today: string): boolean {
  const [year, ...rest] = birthDate.split('-')
  return [String(Number(year) + 18).padStart(4, '0'), ...rest].join('-') <= today
}
