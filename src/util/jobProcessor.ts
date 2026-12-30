import { env } from "node:process"
import { ButtonStyle, ChannelType, ComponentType, channelLink, type RawFile, Routes } from "discord.js"
import { and, eq, isNull, lt } from "drizzle-orm"
import { client } from "@/client"
import { db } from "@/db/index"
import { type Job, jobs, transcriptions } from "@/db/schema"
import type { TranscriptionResult } from "@/util/backend"
import { logger } from "@/util/logger"
import { transcriptionsDurationMs, transcriptionsErrors, transcriptionsTotal } from "@/util/metrics"

const FAILED_JOB_TTL_MS = 24 * 60 * 60 * 1000
const sentences = new Intl.Segmenter(undefined, { granularity: "sentence" })
const words = new Intl.Segmenter(undefined, { granularity: "word" })
const THREADABLE_CHANNEL_TYPES = new Set([ChannelType.GuildText, ChannelType.GuildAnnouncement])

function chunkText(text: string, size = 2000): string[] {
  const chunks: string[] = []
  let rest = text
  while (rest.length > size) {
    // Cut where the sentence crossing the limit starts, or the word if that sentence alone is too long.
    const cut = sentences.segment(rest).containing(size)?.index || words.segment(rest).containing(size)?.index || size
    chunks.push(rest.slice(0, cut).trimEnd())
    rest = rest.slice(cut).trimStart()
  }
  chunks.push(rest)
  return chunks.filter(Boolean)
}

export async function processJobResult(job: Job, result: TranscriptionResult): Promise<void> {
  // Skip if not logged in yet — leaves job in DB for the poller to retry.
  if (!client.token) {
    logger.warn({ jobId: job.id }, "client not logged in, deferring job result to next poll")
    return
  }

  // RETURNING ensures idempotency — webhook and poller can race without double-processing
  const deleted = await db
    .delete(jobs)
    .where(and(eq(jobs.id, job.id), isNull(jobs.failedAt)))
    .returning({ id: jobs.id })
  if (deleted.length === 0) {
    logger.debug({ jobId: job.id }, "job already processed by another handler, skipping")
    return
  }

  if (result.status === "failed") {
    logger.warn({ jobId: job.id, reason: result.reason }, "transcription job failed")
    await postTranscriptionFailure(job, result.reason)
    return
  }

  transcriptionsTotal.add(1, {
    guild_id: job.guildId ?? "dm",
    trigger: job.interactionToken ? (job.writeToDb ? "context-menu" : "private") : "auto"
  })
  transcriptionsDurationMs.record(result.durationMs, { model: job.model })
  logger.info({ jobId: job.id, durationMs: result.durationMs, chars: result.transcription.length }, "transcription job completed")

  let threadId: string | null
  try {
    threadId = await postTranscription(job, result.transcription)
  } catch (err) {
    logger.error({ err, jobId: job.id }, "failed to post transcription")
    await postTranscriptionFailure(job, "discord delivery failed")
    return
  }

  if (!job.writeToDb) return
  await db.insert(transcriptions).values({ messageId: job.originalMessageId, replyMessageId: job.messageId, threadId }).onConflictDoNothing()
}

export async function editReply(job: Job, message: Record<string, unknown>, files?: RawFile[]) {
  const body = { allowed_mentions: { parse: [] }, components: [], ...message }
  if (job.interactionToken) {
    // auth: false — a 401 here would make @discordjs/rest null the bot token globally.
    await client.rest.patch(Routes.webhookMessage(env.CLIENT_ID, job.interactionToken), { body, files, auth: false })
  } else {
    await client.rest.patch(Routes.channelMessage(job.channelId, job.messageId), { body, files })
  }
}

/** Keeps the job as failed so the Retry button can run it again. */
export async function postTranscriptionFailure(job: Job, reason: string): Promise<void> {
  transcriptionsErrors.add(1, { reason })
  await db.delete(jobs).where(lt(jobs.failedAt, new Date(Date.now() - FAILED_JOB_TTL_MS)))
  await db.insert(jobs).values({ ...job, failedAt: new Date() })
  await editReply(job, {
    content: "Sorry, transcription failed.",
    components: [
      {
        type: ComponentType.ActionRow,
        components: [
          {
            type: ComponentType.Button,
            style: ButtonStyle.Primary,
            label: "Retry",
            custom_id: `retry:${job.id}`
          }
        ]
      }
    ]
  })
}

/** Returns the ID of the thread holding the transcript, or null when it was posted without one. */
async function postTranscription(job: Job, transcription: string): Promise<string | null> {
  if (!job.writeToDb) {
    const display = transcription.length > 2000 ? `${transcription.slice(0, 1990)}\n...*(truncated)*` : transcription
    await editReply(job, { content: display })
    return null
  }

  if (transcription.length <= 2000) {
    await editReply(job, { content: transcription })
    return null
  }

  if (!job.guildId) {
    await sendFileReply(job, transcription)
    return null
  }

  let channelType: ChannelType | undefined
  try {
    const channel = (await client.rest.get(Routes.channel(job.channelId))) as { type: ChannelType }
    channelType = channel.type
  } catch (err) {
    logger.warn({ err, jobId: job.id, channelId: job.channelId }, "failed to fetch channel type, falling back to file reply")
  }

  const threadId = channelType !== undefined && THREADABLE_CHANNEL_TYPES.has(channelType) ? await createThreadReply(job, transcription) : null
  if (!threadId) await sendFileReply(job, transcription)
  return threadId
}

async function createThreadReply(job: Job, transcription: string): Promise<string | null> {
  let thread: { id: string }
  try {
    thread = (await client.rest.post(Routes.threads(job.channelId, job.messageId), {
      body: { name: "Transcription", auto_archive_duration: 1440 }
    })) as { id: string }

    for (const chunk of chunkText(transcription)) {
      await client.rest.post(Routes.channelMessages(thread.id), {
        body: { content: chunk, allowed_mentions: { parse: [] } }
      })
    }
  } catch (err) {
    logger.warn({ err, jobId: job.id }, "failed to post transcription thread, falling back to file reply")
    return null
  }

  await editReply(job, { content: `:thread: Done - ${channelLink(thread.id, job.guildId!)}` })

  await client.rest.patch(Routes.channel(thread.id), { body: { locked: true, archived: true } }).catch((err) => logger.warn({ err, jobId: job.id, threadId: thread.id }, "failed to lock transcription thread"))
  return thread.id
}

async function sendFileReply(job: Job, transcription: string) {
  const preview = transcription.slice(0, 500)
  const content = preview.length < transcription.length ? `${preview}...\n*(full transcription attached)*` : preview
  await editReply(job, { content }, [{ name: "transcription.txt", data: Buffer.from(transcription), contentType: "text/plain" }])
}
