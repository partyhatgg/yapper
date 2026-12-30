import { randomUUID } from "node:crypto"
import { and, eq, isNull } from "drizzle-orm"
import { db } from "@/db/index"
import { type Job, jobs, transcriptions } from "@/db/schema"
import { backend } from "@/util/backend"
import { postTranscriptionFailure, processJobResult } from "@/util/jobProcessor"
import { logger } from "@/util/logger"

interface QueueTranscriptionOptions {
  attachmentUrl: string
  originalMessageId: string
  guildId: string | null
  channelId: string
  interactionToken: string | null
  messageId: string
  writeToDb: boolean
}

/** Returns false when the message is already transcribed or in progress, so nothing was queued. */
export async function queueTranscription(opts: QueueTranscriptionOptions): Promise<boolean> {
  const { attachmentUrl, originalMessageId, guildId, channelId, interactionToken, messageId, writeToDb } = opts

  if (writeToDb) {
    const existing = await db.query.transcriptions.findFirst({
      where: eq(transcriptions.messageId, originalMessageId)
    })
    if (existing) return false

    const inProgress = await db.query.jobs.findFirst({
      where: and(eq(jobs.originalMessageId, originalMessageId), isNull(jobs.failedAt))
    })
    if (inProgress) {
      logger.warn({ originalMessageId, jobId: inProgress.id }, "job already in progress, skipping submission")
      return false
    }
  }

  const job: Job = {
    id: randomUUID(),
    model: backend.model,
    attachmentUrl,
    interactionToken,
    channelId,
    messageId,
    originalMessageId,
    guildId,
    writeToDb,
    createdAt: new Date(),
    failedAt: null
  }

  if ("transcribe" in backend) {
    const pending = backend.transcribe(attachmentUrl)
    await db.insert(jobs).values(job)
    pending.then((result) => processJobResult(job, result)).catch((err) => logger.error({ err, jobId: job.id }, "failed to process job result"))
  } else {
    try {
      job.id = await backend.submit(attachmentUrl)
    } catch (err) {
      logger.error({ err, originalMessageId }, "failed to submit transcription job")
      await postTranscriptionFailure(job, "submit failed")
      return true
    }
    await db.insert(jobs).values(job)
  }

  logger.info({ jobId: job.id, originalMessageId }, "queued transcription job")
  return true
}
