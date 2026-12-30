import { env } from "node:process"
import { openrouter } from "@/util/openrouter"
import { runpod } from "@/util/runpod"

export type TranscriptionResult = { status: "completed"; transcription: string; durationMs: number } | { status: "failed"; reason: string }

/** Returns the transcript in the same request. Must resolve to a failed result rather than reject. */
export interface DirectBackend {
  model: string
  requiredEnv: string[]
  transcribe(attachmentUrl: string): Promise<TranscriptionResult>
}

/** Runs jobs remotely. submit returns a job ID, and poll returns null while that job is still running. */
export interface QueuedBackend {
  model: string
  requiredEnv: string[]
  submit(attachmentUrl: string): Promise<string>
  poll(jobId: string): Promise<TranscriptionResult | null>
}

const backends: Record<string, DirectBackend | QueuedBackend> = { runpod, openrouter }
const backendName = env.TRANSCRIPTION_BACKEND || "runpod"

if (!Object.hasOwn(backends, backendName)) {
  throw new Error(`Unknown TRANSCRIPTION_BACKEND "${backendName}"`)
}

export const backend = backends[backendName]!

const missingEnv = backend.requiredEnv.filter((name) => !env[name])
if (missingEnv.length > 0) {
  throw new Error(`Missing environment variables for the ${backendName} backend: ${missingEnv.join(", ")}`)
}
