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

export function listSchemes(language, signal) {
  return request(`/schemes?lang=${language}`, { signal })
}

export function askQuestion(query, language, profile, { context, responseLanguage, crmMachine } = {}) {
  return request('/query', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query, ui_language: language, farmer_profile: profile ?? {}, context, response_language: responseLanguage,
      crm_machine: crmMachine,
    }),
  })
}

export function recallConversation(language, transcript, history, machine) {
  return request(machine ? '/interview/machine' : '/interview/recall', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify({ language, transcript, history, machine }),
  })
}

export function getInterviewHelp(fact, language, transcript, history) {
  return request('/interview/help', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify({
      language, transcript, field: fact.field, question: fact.prompt,
      options: fact.options.map(option => option.label), explanation: fact.explanation || '',
      history,
    }),
  })
}

export function matchInterviewReply(transcript, questions) {
  return request('/pm-kisan/replies', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transcript, questions }),
  })
}

export function getChecklist(schemeId, language, signal) {
  return request(`/schemes/${encodeURIComponent(schemeId)}/checklist?lang=${encodeURIComponent(language)}`, { signal })
}

export function transcribeAudio(audio, signal, replyLanguage) {
  const extension = audio.type.split(';')[0].split('/')[1] || 'webm'
  const form = new FormData()
  form.append('audio', audio, `recording.${extension}`)
  // Very short replies have little language context. Keep initial questions auto-detected.
  if (replyLanguage) form.append('language_hint', replyLanguage)
  return request('/stt', { method: 'POST', body: form, signal })
}

export async function speakAnswer(text, language, signal) {
  const response = await fetch(`${apiBase}/tts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, language }),
    signal,
  })
  if (!response.ok || !response.headers.get('content-type')?.startsWith('audio/')) {
    throw new Error('Server speech is unavailable')
  }
  const audio = await response.blob()
  if (!audio.size) throw new Error('Server returned empty audio')
  return audio
}
