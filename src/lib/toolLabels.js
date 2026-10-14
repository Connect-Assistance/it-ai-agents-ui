// Nombres legibles de las herramientas de los agentes.
//
// Vivía solo en AnaDashboard.jsx, así que Métricas mostraba el nombre técnico
// crudo en las etapas de los embudos (`start_procedure`, `crear_caso`). Ahora
// es compartido: lo usan el panel "Herramientas del agente" y las etiquetas de
// etapa de Métricas.
//
// Sobre el sufijo de ambiente: en ElevenLabs la misma herramienta puede
// registrarse como `documentar_llamada`, `documentar_llamada_prod` o
// `..._stg` según dónde se despliegue. El diccionario guarda el nombre base y
// `toolLabel()` quita el sufijo antes de buscar, para que una herramienta no
// se quede sin etiqueta solo por estar en otro ambiente.

export const TOOL_LABELS = {
  // Ana (MMM · fumigación)
  member_lookup: 'Validar afiliado',
  check_coverage: 'Verificar cobertura',
  create_service_request: 'Crear solicitud (Helios)',
  GMapsPRD_search_places: 'Ubicar dirección',
  GoogleMapsMCP_search_places: 'Ubicar dirección',
  search_places: 'Ubicar dirección',

  // Karla (SODA · JumpStart)
  buscar_cliente_por_tablilla: 'Buscar cliente por tablilla',
  consultar_servicios_en_curso: 'Consultar servicios en curso',
  consultar_cobertura: 'Consultar cobertura',
  resolve_location: 'Resolver ubicación',
  crear_caso: 'Crear caso',
  enviar_estado: 'Enviar estado (WhatsApp)',
  documentar_llamada: 'Documentar llamada',
  transferir_llamada: 'Transferir a cabina',
  'transfer-handler-router': 'Transferir a cabina',

  // Antonio (MMM · confirmación de citas)
  'helios-ivr-appointment-callback': 'Registrar resultado (Helios)',

  // Comunes a todos — son de sistema, no del negocio (ver SYSTEM_TOOLS)
  transfer_to_number: 'Transferir a humano',
  end_call: 'Finalizar llamada',
  start_procedure: 'Inicio del flujo',
  end_procedure: 'Fin del flujo',
};

// Herramientas de plomería del propio motor de voz: no dicen nada del negocio
// y son las más ejecutadas de todas, así que opacan al resto si se listan
// mezcladas. Quien consuma esta lista decide si las muestra.
export const SYSTEM_TOOLS = new Set([
  'start_procedure', 'end_procedure', 'end_call',
]);

const ENV_SUFFIX = /_(prod|produccion|producción|stg|staging|dev|test|qa)$/i;

/** Nombre base de la herramienta, sin el sufijo de ambiente. */
export function baseToolName(tool) {
  return String(tool || '').replace(ENV_SUFFIX, '');
}

/**
 * Etiqueta legible de una herramienta. Si no está en el diccionario devuelve
 * el nombre tal cual, que es mejor que una cadena vacía y además hace visible
 * en pantalla que falta mapear algo.
 */
export function toolLabel(tool) {
  if (!tool) return '';
  return TOOL_LABELS[tool] || TOOL_LABELS[baseToolName(tool)] || String(tool);
}

/** true si la herramienta es de sistema (ignorando el sufijo de ambiente). */
export function isSystemTool(tool) {
  return SYSTEM_TOOLS.has(baseToolName(tool));
}
