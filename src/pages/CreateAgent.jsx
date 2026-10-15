import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { fetchAPI } from '../lib/api'
import { Loader2, ChevronRight, ChevronLeft, Check, AlertCircle, Upload, X, FileText, Sparkles } from 'lucide-react'
import * as pdfjsLib from 'pdfjs-dist'
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.mjs', import.meta.url).toString()

// ── Constantes ───────────────────────────────────────────────────────────────

const STEPS = ['Identidad', 'Comportamiento', 'Confirmar']

const CATEGORIES = [
  { value: 'voice', label: 'Voz', desc: 'Agente de llamadas entrantes o salientes' },
  { value: 'chat',  label: 'Chat', desc: 'Agente de mensajería o widget web' },
]

const LANGUAGES = [
  { value: 'es', label: 'Español' },
  { value: 'en', label: 'English' },
  { value: 'pt', label: 'Português' },
]

// ── Helpers ──────────────────────────────────────────────────────────────────

function slugify(str) {
  return str.toLowerCase().trim()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 40)
}

async function extractPdfText(file) {
  const buf = await file.arrayBuffer()
  const pdf = await pdfjsLib.getDocument({ data: buf }).promise
  const pages = []
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i)
    const content = await page.getTextContent()
    pages.push(content.items.map(it => it.str).join(' '))
  }
  return pages.join('\n\n').slice(0, 50000)
}

// ── Componente principal ─────────────────────────────────────────────────────

export default function CreateAgent() {
  const navigate = useNavigate()
  const [step, setStep]   = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError]   = useState('')
  const [created, setCreated] = useState(null)

  // Catálogos
  const [voices, setVoices]   = useState([])
  const [llms, setLlms]       = useState([])
  const [loadingCatalogs, setLoadingCatalogs] = useState(true)

  // Formulario
  const [form, setForm] = useState({
    name: '', slug: '', client: '', country: '',
    category: 'voice', language: 'es',
    llm_model: '', voice_id: '', voice_name: '',
    system_prompt: '', first_message: '',
  })

  // PDF
  const [pdfFiles, setPdfFiles]   = useState([])
  const [pdfText, setPdfText]     = useState('')
  const [pdfLoading, setPdfLoading] = useState(false)

  // Generación de prompt
  const [genInput, setGenInput]   = useState('')
  const [generating, setGenerating] = useState(false)
  const [genError, setGenError]   = useState('')

  function upd(fields) { setForm(f => ({ ...f, ...fields })) }

  // Cargar catálogos al montar
  useEffect(() => {
    Promise.all([
      fetchAPI('/catalog/llms').catch(() => ({ items: [] })),
      fetchAPI('/catalog/voices').catch(() => ({ items: [] })),
    ]).then(([llmRes, voiceRes]) => {
      const llmList = llmRes?.items || []
      const voiceList = voiceRes?.items || []
      setLlms(llmList)
      setVoices(voiceList)
      // Defaults
      const defaultLlm = llmList.find(l => l.model_id?.includes('claude') || l.is_default) || llmList[0]
      const defaultVoice = voiceList.find(v => v.language === 'es') || voiceList[0]
      upd({
        llm_model: defaultLlm?.model_id || 'claude-3-5-haiku-20241022',
        voice_id: defaultVoice?.voice_id || '',
        voice_name: defaultVoice?.name || '',
      })
    }).finally(() => setLoadingCatalogs(false))
  }, [])

  // Auto-slug desde nombre
  useEffect(() => {
    if (form.name) upd({ slug: slugify(form.name) })
  }, [form.name])

  // ── PDF ──────────────────────────────────────────────────────────────────

  async function handlePdfDrop(e) {
    e.preventDefault()
    const files = Array.from(e.dataTransfer?.files || e.target.files || [])
      .filter(f => f.name.endsWith('.pdf') || f.name.endsWith('.txt'))
    if (!files.length) return
    setPdfLoading(true)
    try {
      const texts = await Promise.all(files.map(f =>
        f.name.endsWith('.pdf') ? extractPdfText(f) : f.text()
      ))
      setPdfFiles(prev => [...prev, ...files])
      setPdfText(prev => [prev, ...texts].filter(Boolean).join('\n\n').slice(0, 80000))
    } catch (err) {
      console.warn('[PDF] Error extrayendo texto:', err)
    } finally {
      setPdfLoading(false)
    }
  }

  function removePdf(name) {
    setPdfFiles(prev => prev.filter(f => f.name !== name))
    setPdfText('')
  }

  // ── Generar prompt ────────────────────────────────────────────────────────

  async function handleGenerate() {
    if (!genInput.trim() && !pdfText) return
    setGenerating(true)
    setGenError('')
    try {
      const res = await fetchAPI('/prompt-templates/generate', {
        method: 'POST',
        body: JSON.stringify({
          description: genInput,
          agent_type: form.category,
          country: form.country,
          client: form.client,
          language: form.language,
          pdf_text: pdfText || undefined,
          pdf_filename: pdfFiles.map(f => f.name).join(', ') || undefined,
        }),
      })
      upd({
        system_prompt: res.system_prompt || '',
        first_message: res.first_message || form.first_message,
      })
    } catch (err) {
      setGenError('No se pudo generar el prompt. Intenta de nuevo.')
    } finally {
      setGenerating(false)
    }
  }

  // ── Validación por paso ───────────────────────────────────────────────────

  function canAdvance() {
    if (step === 0) return Boolean(form.name && form.client && form.country && form.category)
    if (step === 1) return Boolean(form.system_prompt.trim().length > 50)
    return true
  }

  // ── Crear agente ──────────────────────────────────────────────────────────

  async function handleCreate() {
    setSaving(true)
    setError('')
    try {
      const payload = {
        name: form.name,
        slug: form.slug,
        client: form.client,
        country: form.country,
        category: form.category,
        channels: [],
        config: {
          system_prompt: form.system_prompt,
          first_message: form.first_message,
          language: form.language,
          llm_model: form.llm_model,
          temperature: 0.5,
          max_duration_secs: 300,
          ...(form.category !== 'chat' && form.voice_id ? {
            voice_settings: {
              voice_ref: form.voice_id,
              language: form.language,
              stability: 0.5,
              similarity_boost: 0.75,
            },
          } : {}),
        },
      }
      const agent = await fetchAPI('/agents', { method: 'POST', body: JSON.stringify(payload) })
      setCreated(agent)
    } catch (err) {
      setError(err?.message || 'No se pudo crear el agente. Verifica los datos e intenta de nuevo.')
    } finally {
      setSaving(false)
    }
  }

  // ── Render: Éxito ─────────────────────────────────────────────────────────

  if (created) {
    return (
      <div style={{ maxWidth: 560, margin: '80px auto', padding: 32, textAlign: 'center' }}>
        <div style={{ width: 56, height: 56, borderRadius: '50%', background: '#dcfce7', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px' }}>
          <Check size={28} style={{ color: '#16a34a' }} />
        </div>
        <h2 style={{ fontSize: 20, fontWeight: 600, margin: '0 0 8px', color: 'var(--text-primary)' }}>
          Agente creado
        </h2>
        <p style={{ fontSize: 14, color: 'var(--text-muted)', margin: '0 0 24px' }}>
          <strong>{created.name}</strong> fue creado exitosamente en ElevenLabs.
        </p>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
          <button
            onClick={() => { setCreated(null); setStep(0); setForm({ name: '', slug: '', client: '', country: '', category: 'voice', language: 'es', llm_model: form.llm_model, voice_id: form.voice_id, voice_name: form.voice_name, system_prompt: '', first_message: '' }); setPdfFiles([]); setPdfText(''); setGenInput('') }}
            style={{ padding: '8px 20px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface-1)', color: 'var(--text-secondary)', fontSize: 13, cursor: 'pointer', fontWeight: 500 }}>
            Crear otro
          </button>
          <button
            onClick={() => navigate('/')}
            style={{ padding: '8px 20px', borderRadius: 8, border: 'none', background: '#1A73E8', color: '#fff', fontSize: 13, cursor: 'pointer', fontWeight: 500 }}>
            Ir al dashboard
          </button>
        </div>
      </div>
    )
  }

  // ── Render: Wizard ────────────────────────────────────────────────────────

  return (
    <div style={{ maxWidth: 680, margin: '0 auto', padding: '32px 24px' }}>

      {/* Header */}
      <div style={{ marginBottom: 32 }}>
        <h1 style={{ fontSize: 18, fontWeight: 600, color: 'var(--text-primary)', margin: '0 0 4px' }}>
          Crear agente
        </h1>
        <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>
          El agente se creará en ElevenLabs y quedará disponible para configurar su canal.
        </p>
      </div>

      {/* Steps */}
      <div style={{ display: 'flex', gap: 0, marginBottom: 32 }}>
        {STEPS.map((s, i) => (
          <div key={s} style={{ display: 'flex', alignItems: 'center', flex: i < STEPS.length - 1 ? 1 : undefined }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{
                width: 24, height: 24, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 11, fontWeight: 700,
                background: i < step ? '#1A73E8' : i === step ? '#1A73E8' : 'var(--surface-2)',
                color: i <= step ? '#fff' : 'var(--text-muted)',
                border: i === step ? 'none' : i < step ? 'none' : '1px solid var(--border)',
              }}>
                {i < step ? <Check size={12} /> : i + 1}
              </div>
              <span style={{ fontSize: 12, fontWeight: i === step ? 600 : 400, color: i === step ? 'var(--text-primary)' : 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                {s}
              </span>
            </div>
            {i < STEPS.length - 1 && (
              <div style={{ flex: 1, height: 1, background: i < step ? '#1A73E8' : 'var(--border)', margin: '0 12px' }} />
            )}
          </div>
        ))}
      </div>

      {/* ── PASO 0: Identidad ──────────────────────────────────────────── */}
      {step === 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <div>
              <label style={labelStyle}>Nombre del agente *</label>
              <input style={inputStyle} value={form.name} onChange={e => upd({ name: e.target.value })}
                placeholder="ej: Antonio" autoFocus />
            </div>
            <div>
              <label style={labelStyle}>Slug</label>
              <input style={{ ...inputStyle, fontFamily: 'monospace', fontSize: 12, color: 'var(--text-muted)' }}
                value={form.slug} onChange={e => upd({ slug: e.target.value })} placeholder="auto-generado" />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <div>
              <label style={labelStyle}>Cliente *</label>
              <input style={inputStyle} value={form.client} onChange={e => upd({ client: e.target.value })}
                placeholder="ej: MMM Home Services" />
            </div>
            <div>
              <label style={labelStyle}>País *</label>
              <input style={inputStyle} value={form.country} onChange={e => upd({ country: e.target.value })}
                placeholder="ej: Puerto Rico" />
            </div>
          </div>

          <div>
            <label style={labelStyle}>Tipo de agente *</label>
            <div style={{ display: 'flex', gap: 10 }}>
              {CATEGORIES.map(c => (
                <button key={c.value}
                  onClick={() => upd({ category: c.value })}
                  style={{
                    flex: 1, padding: '10px 14px', borderRadius: 8, cursor: 'pointer', textAlign: 'left',
                    border: form.category === c.value ? '2px solid #1A73E8' : '1px solid var(--border)',
                    background: form.category === c.value ? '#EBF3FE' : 'var(--surface-1)',
                    transition: 'all .15s',
                  }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: form.category === c.value ? '#1A73E8' : 'var(--text-primary)', marginBottom: 2 }}>{c.label}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{c.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <div>
              <label style={labelStyle}>Idioma</label>
              <select style={selectStyle} value={form.language} onChange={e => upd({ language: e.target.value })}>
                {LANGUAGES.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
              </select>
            </div>
            {form.category !== 'chat' && (
              <div>
                <label style={labelStyle}>Voz {loadingCatalogs && <span style={{ color: 'var(--text-muted)', fontSize: 10 }}>(cargando…)</span>}</label>
                <select style={selectStyle} value={form.voice_id}
                  onChange={e => {
                    const v = voices.find(v => v.voice_id === e.target.value)
                    upd({ voice_id: e.target.value, voice_name: v?.name || '' })
                  }}>
                  {voices.length === 0 && <option value="">Sin voces disponibles</option>}
                  {voices.map(v => <option key={v.voice_id} value={v.voice_id}>{v.name} ({v.language || '?'})</option>)}
                </select>
              </div>
            )}
          </div>

          <div>
            <label style={labelStyle}>Modelo LLM {loadingCatalogs && <span style={{ color: 'var(--text-muted)', fontSize: 10 }}>(cargando…)</span>}</label>
            <select style={selectStyle} value={form.llm_model} onChange={e => upd({ llm_model: e.target.value })}>
              {llms.length === 0 && <option value="claude-3-5-haiku-20241022">Claude 3.5 Haiku (default)</option>}
              {llms.map(l => <option key={l.model_id} value={l.model_id}>{l.name || l.model_id}</option>)}
            </select>
          </div>
        </div>
      )}

      {/* ── PASO 1: Comportamiento ────────────────────────────────────── */}
      {step === 1 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>

          {/* Upload PDF */}
          <div>
            <label style={labelStyle}>Documentos de referencia <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(opcional)</span></label>
            <div
              onDrop={handlePdfDrop} onDragOver={e => e.preventDefault()}
              style={{
                border: '2px dashed var(--border)', borderRadius: 8, padding: '20px 16px',
                textAlign: 'center', cursor: 'pointer', position: 'relative',
                background: pdfLoading ? 'var(--surface-2)' : 'var(--surface-1)',
                transition: 'background .15s',
              }}
              onClick={() => document.getElementById('pdf-upload-main').click()}>
              <input id="pdf-upload-main" type="file" accept=".pdf,.txt" multiple style={{ display: 'none' }} onChange={handlePdfDrop} />
              {pdfLoading
                ? <><Loader2 size={16} style={{ display: 'inline', marginRight: 6, animation: 'spin 1s linear infinite' }} />Extrayendo texto…</>
                : <>
                    <Upload size={18} style={{ color: 'var(--text-muted)', marginBottom: 6 }} />
                    <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                      Arrastrá o hacé clic para subir <strong>libreto, diagrama de flujo o documentación</strong>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>PDF o TXT · Claude lo usará para generar el prompt</div>
                  </>
              }
            </div>
            {pdfFiles.length > 0 && (
              <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 4 }}>
                {pdfFiles.map(f => (
                  <div key={f.name} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', background: 'var(--surface-2)', borderRadius: 6, fontSize: 12 }}>
                    <FileText size={13} style={{ color: '#1A73E8', flexShrink: 0 }} />
                    <span style={{ flex: 1, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>
                    <button onClick={() => removePdf(f.name)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 2 }}>
                      <X size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Generador */}
          <div>
            <label style={labelStyle}>Descripción para generar el prompt</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <textarea
                value={genInput}
                onChange={e => setGenInput(e.target.value)}
                placeholder="Describe qué hace el agente, a quién atiende, su objetivo principal…"
                rows={3}
                style={{ ...inputStyle, flex: 1, resize: 'vertical', lineHeight: 1.5 }}
              />
              <button
                onClick={handleGenerate}
                disabled={generating || (!genInput.trim() && !pdfText)}
                style={{
                  alignSelf: 'flex-end', padding: '8px 16px', borderRadius: 8, cursor: 'pointer',
                  background: '#1A73E8', color: '#fff', border: 'none', fontSize: 12, fontWeight: 600,
                  display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap',
                  opacity: generating || (!genInput.trim() && !pdfText) ? 0.6 : 1,
                }}>
                {generating
                  ? <><Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} /> Generando…</>
                  : <><Sparkles size={13} /> Generar</>}
              </button>
            </div>
            {genError && <div style={{ fontSize: 11, color: 'var(--danger, #dc2626)', marginTop: 4 }}>{genError}</div>}
          </div>

          {/* System prompt */}
          <div>
            <label style={labelStyle}>System prompt *</label>
            <textarea
              value={form.system_prompt}
              onChange={e => upd({ system_prompt: e.target.value })}
              placeholder="El agente se comportará según lo que escribas aquí, o generalo automáticamente arriba…"
              rows={10}
              style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.6, fontFamily: 'monospace', fontSize: 12 }}
            />
            <div style={{ fontSize: 11, color: form.system_prompt.length > 50 ? 'var(--text-muted)' : '#f59e0b', marginTop: 4 }}>
              {form.system_prompt.length} caracteres {form.system_prompt.length < 50 && '· Mínimo 50 para continuar'}
            </div>
          </div>

          {/* Primer mensaje */}
          <div>
            <label style={labelStyle}>Primer mensaje <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(opcional)</span></label>
            <input
              style={inputStyle}
              value={form.first_message}
              onChange={e => upd({ first_message: e.target.value })}
              placeholder="ej: Hola, hablas con Antonio de MMM Home Services, ¿en qué te ayudo?"
            />
          </div>
        </div>
      )}

      {/* ── PASO 2: Confirmar ─────────────────────────────────────────── */}
      {step === 2 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 10, padding: 20 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 14 }}>Resumen del agente</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              {[
                ['Nombre', form.name],
                ['Slug', form.slug],
                ['Cliente', form.client],
                ['País', form.country],
                ['Tipo', form.category],
                ['Idioma', form.language],
                ['Voz', form.voice_name || '—'],
                ['Modelo LLM', form.llm_model],
              ].map(([k, v]) => (
                <div key={k}>
                  <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: 2 }}>{k}</div>
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)', fontFamily: k === 'Slug' ? 'monospace' : undefined }}>{v}</div>
                </div>
              ))}
            </div>
            {form.first_message && (
              <div style={{ marginTop: 12 }}>
                <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: 4 }}>Primer mensaje</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', fontStyle: 'italic' }}>"{form.first_message}"</div>
              </div>
            )}
          </div>

          <div style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 10, padding: 16 }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: 8 }}>System prompt</div>
            <pre style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.6, margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxHeight: 200, overflow: 'auto' }}>
              {form.system_prompt}
            </pre>
          </div>

          {error && (
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '10px 14px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8 }}>
              <AlertCircle size={15} style={{ color: '#dc2626', flexShrink: 0, marginTop: 1 }} />
              <span style={{ fontSize: 12, color: '#dc2626' }}>{error}</span>
            </div>
          )}
        </div>
      )}

      {/* ── Navegación ───────────────────────────────────────────────── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 28 }}>
        <button
          onClick={() => step > 0 ? setStep(s => s - 1) : navigate(-1)}
          style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface-1)', color: 'var(--text-secondary)', fontSize: 13, cursor: 'pointer' }}>
          <ChevronLeft size={14} /> {step === 0 ? 'Cancelar' : 'Atrás'}
        </button>

        {step < STEPS.length - 1 ? (
          <button
            onClick={() => setStep(s => s + 1)}
            disabled={!canAdvance()}
            style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 20px', borderRadius: 8, border: 'none', background: canAdvance() ? '#1A73E8' : 'var(--border)', color: canAdvance() ? '#fff' : 'var(--text-muted)', fontSize: 13, fontWeight: 600, cursor: canAdvance() ? 'pointer' : 'not-allowed' }}>
            Siguiente <ChevronRight size={14} />
          </button>
        ) : (
          <button
            onClick={handleCreate}
            disabled={saving}
            style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 24px', borderRadius: 8, border: 'none', background: '#1A73E8', color: '#fff', fontSize: 13, fontWeight: 600, cursor: saving ? 'not-allowed' : 'pointer', opacity: saving ? 0.7 : 1 }}>
            {saving ? <><Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> Creando…</> : <><Check size={14} /> Crear agente</>}
          </button>
        )}
      </div>
    </div>
  )
}

// ── Estilos compartidos ───────────────────────────────────────────────────────

const labelStyle = {
  display: 'block', fontSize: 11, fontWeight: 600,
  color: 'var(--text-muted)', textTransform: 'uppercase',
  letterSpacing: '.05em', marginBottom: 6,
}

const inputStyle = {
  width: '100%', padding: '8px 10px', borderRadius: 8,
  border: '1px solid var(--border)', background: 'var(--surface-1)',
  color: 'var(--text-primary)', fontSize: 13,
  boxSizing: 'border-box', outline: 'none',
}

const selectStyle = {
  ...inputStyle, cursor: 'pointer', appearance: 'auto',
}
