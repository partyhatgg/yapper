import { env } from "node:process"
import type { QueuedBackend, TranscriptionResult } from "@/util/backend"

export interface RunpodJobStatus {
  id: string
  status: "IN_QUEUE" | "IN_PROGRESS" | "COMPLETED" | "FAILED" | "CANCELLED"
  output?: {
    transcription: string
    detected_language?: string
  }
  error?: string
  delayTime?: number
  executionTime?: number
}

export function parseRunpodStatus(job: RunpodJobStatus): TranscriptionResult | null {
  if (job.status === "IN_QUEUE" || job.status === "IN_PROGRESS") return null
  if (job.status !== "COMPLETED" || !job.output?.transcription) return { status: "failed", reason: job.error ?? job.status }
  return { status: "completed", transcription: job.output.transcription, durationMs: (job.delayTime ?? 0) + (job.executionTime ?? 0) }
}

export const runpod: QueuedBackend = {
  model: "turbo",
  requiredEnv: ["RUNPOD_ENDPOINT_ID", "RUNPOD_API_KEY"],

  async submit(attachmentUrl) {
    const response = await fetch(`https://api.runpod.ai/v2/${env.RUNPOD_ENDPOINT_ID}/run`, {
      signal: AbortSignal.timeout(10_000),
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.RUNPOD_API_KEY}`
      },
      body: JSON.stringify({
        input: {
          audio: attachmentUrl,
          model: "turbo",
          transcription: "plain_text",
          translate: false,
          temperature: 0
        },
        webhook: env.CALLBACK_URL ? `${env.CALLBACK_URL}/webhook/runpod` : undefined
      })
    })

    if (!response.ok) {
      throw new Error(`Runpod submit failed: ${response.status} ${await response.text()}`)
    }

    const job = (await response.json()) as RunpodJobStatus
    return job.id
  },

  async poll(jobId) {
    const response = await fetch(`https://api.runpod.ai/v2/${env.RUNPOD_ENDPOINT_ID}/status/${jobId}`, {
      signal: AbortSignal.timeout(10_000),
      headers: {
        Authorization: `Bearer ${env.RUNPOD_API_KEY}`
      }
    })
    if (!response.ok) {
      throw new Error(`Runpod status check failed: ${response.status} ${await response.text()}`)
    }
    return parseRunpodStatus((await response.json()) as RunpodJobStatus)
  }
}
