// Cliente ligero para consultar Supabase directamente desde el frontend.
// Solo se usa en páginas que necesitan datos en tiempo real (p.ej. Auditoría)
// sin pasar por el backend de Azure.
const SUPABASE_URL = import.meta.env.VITE_RBAC_URL
const SUPABASE_ANON_KEY = import.meta.env.VITE_RBAC_ANON_KEY

export async function supabaseQuery(table, params = {}) {
  const { select = '*', filters = {}, order, limit, offset } = params

  let url = `${SUPABASE_URL}/rest/v1/${table}?select=${encodeURIComponent(select)}`

  // Filtros: { column: value } → columna=eq.valor
  for (const [col, val] of Object.entries(filters)) {
    if (val !== undefined && val !== null && val !== '') {
      url += `&${col}=eq.${encodeURIComponent(val)}`
    }
  }

  if (order) url += `&order=${encodeURIComponent(order)}`
  if (limit) url += `&limit=${limit}`
  if (offset) url += `&offset=${offset}`

  const res = await fetch(url, {
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
  })

  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.message || `Supabase error ${res.status}`)
  }

  return res.json()
}
