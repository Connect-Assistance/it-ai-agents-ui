// Día calendario en la zona horaria del país del agente (no la del navegador
// ni UTC). Ej.: en Puerto Rico (UTC-4), a las 9 p. m. del 28/09 el "hoy" es
// 28/09, aunque en UTC ya sea 29/09.

// Fecha de hoy (YYYY-MM-DD) en `tz`.
export function todayIn(tz) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}

// Suma n días a una fecha YYYY-MM-DD (aritmética de calendario, sin husos).
export function addDays(dateStr, n) {
  const d = new Date(`${dateStr}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
