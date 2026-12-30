import { basename } from "node:path"
import { env } from "node:process"
import { setTimeout as sleep } from "node:timers/promises"
import type { DirectBackend, TranscriptionResult } from "@/util/backend"
import { logger } from "@/util/logger"

const MODEL = env.OPENROUTER_MODEL || "openai/whisper-large-v3-turbo"
const MAX_ATTEMPTS = 3

async function requestTranscription(attachmentUrl: string): Promise<TranscriptionResult> {
  const startedAt = Date.now()

  const audio = await fetch(attachmentUrl, { signal: AbortSignal.timeout(30_000) })
  if (audio.status === 429 || audio.status >= 500) throw new Error(`Attachment download failed: ${audio.status}`)
  if (!audio.ok) return { status: "failed", reason: `attachment download ${audio.status}` }

  const form = new FormData()
  form.set("model", MODEL)
  form.set("temperature", "0")
  form.set("provider", JSON.stringify({ data_collection: "deny", zdr: true }))
  form.set("file", await audio.blob(), basename(new URL(attachmentUrl).pathname))

  const response = await fetch("https://openrouter.ai/api/v1/audio/transcriptions", {
    signal: AbortSignal.timeout(70_000),
    method: "POST",
    headers: { Authorization: `Bearer ${env.OPENROUTER_API_KEY}` },
    body: form
  })
  if (response.status === 429 || response.status >= 500) {
    throw new Error(`OpenRouter transcription failed: ${response.status} ${await response.text()}`)
  }
  if (!response.ok) {
    logger.error({ status: response.status, body: await response.text() }, "OpenRouter rejected transcription")
    return { status: "failed", reason: `openrouter ${response.status}` }
  }

  const { text } = (await response.json()) as { text: string }
  if (!text.trim()) return { status: "failed", reason: "empty transcription" }
  return { status: "completed", transcription: text.trim(), durationMs: Date.now() - startedAt }
}

export const openrouter: DirectBackend = {
  model: MODEL,
  requiredEnv: ["OPENROUTER_API_KEY"],

  async transcribe(attachmentUrl) {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        return await requestTranscription(attachmentUrl)
      } catch (err) {
        logger.warn({ err, attempt }, "OpenRouter transcription attempt failed")
        if (attempt < MAX_ATTEMPTS) await sleep(attempt * 1_000)
      }
    }
    return { status: "failed", reason: "openrouter unavailable" }
  }
}
