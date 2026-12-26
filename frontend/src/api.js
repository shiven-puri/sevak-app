// Hosted builds may override the public API URL (including /api/v1).
const apiBase = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '')

async function request(path, options = {}) {
  const response = await fetch(`${apiBase}${path}`, options)
  const body = await response.json().catch(() => null)
  if (!response.ok || !body) {
    const error = new Error('API request failed')
    error.code = body?.error?.code ?? body?.code
    error.fallback = body?.fallback
    throw error
  }
  return body
}

export async function speechProvider(signal) {
  const response = await fetch(`${apiBase}/health`, { signal })
  // Read the speech setting even if health reports a database outage.
  const body = await response.json()
  return body.stt_provider
}

export function askQuestion(query, language, profile) {
  return request('/query', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, ui_language: language, farmer_profile: profile ?? {} }),
  })
}

export function transcribeAudio(audio, language, signal) {
  const extension = audio.type.split(';')[0].split('/')[1] || 'webm'
  const form = new FormData()
  form.append('audio', audio, `recording.${extension}`)
  form.append('language_hint', language)
  return request('/stt', { method: 'POST', body: form, signal })
}
