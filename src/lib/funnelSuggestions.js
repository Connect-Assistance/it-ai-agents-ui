// Sugerencias de vistas de embudo.
//
// Las que vienen del API se deducen del system prompt del agente, lo que tiene
// dos problemas: repiten vistas que el equipo ya guardó, y a veces proponen lo
// mismo con otras palabras. Además se quedan en lo que el guion dice que el
// agente hace, no en lo que de verdad ocurre en las llamadas.
//
// Aquí se hacen dos cosas: deduplicar (contra lo guardado y entre sí) y
// agregar un set curado por agente, escrito a partir de lo que se verificó que
// tiene datos reales. Las curadas pasan por el mismo camino que las del API
// (se construyen contra el backend y se validan antes de poder guardarse), así
// que si alguna dejara de traer datos, no se puede guardar igual.

/** Clave de comparación: sin acentos, sin signos, en minúsculas. */
export function normalizar(texto) {
  return String(texto || '')
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// Set curado por agente. `query_text` es la pregunta en lenguaje natural que
// se le manda al backend, igual que si la escribiera una persona en el
// constructor. Cada una mide algo distinto: si dos miden lo mismo, sobra una.
const CURADAS = {
  // Karla — SODA, asistencia en carretera (JumpStart)
  karla: [
    { name: 'Motivos de transferencia a cabina',
      query_text: 'distribución de los motivos de escalamiento de las llamadas que se transfirieron a cabina' },
    { name: 'Llamadas que reintentan la tablilla',
      query_text: 'cuántas llamadas consultaron la tablilla más de una vez antes de continuar' },
    { name: 'Cobertura: pasa o no pasa',
      query_text: 'de las llamadas que llegaron a consultar cobertura, cuántas continuaron y cuántas se escalaron por no tener cobertura' },
    { name: 'Terminan sin caso y sin transferir',
      query_text: 'llamadas que no crearon caso y tampoco se transfirieron a cabina' },
  ],
  // Ana — MMM, fumigación
  ana: [
    { name: 'Motivos de escalamiento',
      query_text: 'distribución de los motivos de escalamiento de las llamadas que se transfirieron a un agente' },
    { name: 'Dónde falla la validación del afiliado',
      query_text: 'de las llamadas que intentaron validar al afiliado, cuántas lo lograron y cuántas se escalaron' },
    { name: 'Llegan a cobertura pero no crean el PO',
      query_text: 'llamadas que consultaron cobertura pero no llegaron a crear la solicitud de servicio' },
    { name: 'Cuántas resuelven sola vs escalan',
      query_text: 'comparación entre llamadas que terminaron en solicitud creada y llamadas que se escalaron' },
  ],
};

/** Sugerencias curadas del agente, o [] si no hay set para él. */
export function curadasDe(agentName) {
  return CURADAS[normalizar(agentName)] || [];
}

/**
 * Lista final de sugerencias: las del API más las curadas, quitando las que ya
 * están guardadas y las repetidas entre sí.
 *
 * @param {Array}  delApi    sugerencias que devolvió el backend
 * @param {Array}  guardadas vistas ya guardadas del agente (usa .name)
 * @param {string} agentName nombre del agente, para el set curado
 */
export function construirSugerencias(delApi, guardadas, agentName) {
  const yaGuardadas = new Set((guardadas || []).map(f => normalizar(f.name)));
  const vistas = new Set();
  const salida = [];

  for (const s of [...(delApi || []), ...curadasDe(agentName)]) {
    const nombre = normalizar(s?.name);
    // Sin nombre no hay forma de compararla; se deja pasar tal cual.
    if (!nombre) { salida.push(s); continue; }
    if (yaGuardadas.has(nombre) || vistas.has(nombre)) continue;
    vistas.add(nombre);
    salida.push(s);
  }
  return salida;
}
