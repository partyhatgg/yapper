import { and, isNull, lt } from "drizzle-orm"
import { db } from "@/db/index"
import { type Job, jobs } from "@/db/schema"
import { backend, type DirectBackend, type QueuedBackend, type TranscriptionResult } from "@/util/backend"
import { processJobResult } from "@/util/jobProcessor"
import { logger } from "@/util/logger"

const POLL_INTERVAL_MS = 1_000
const POLL_AFTER_SUBMIT_MS = 5_000
const JOB_MAX_AGE_MS = 30 * 60 * 1000

export async function recoverJobs(): Promise<void> {
  if ("transcribe" in backend) {
    await rerunInterruptedJobs(backend)
    return
  }

  const queuedBackend = backend
  setInterval(() => pollPendingJobs(queuedBackend).catch((err) => logger.error({ err }, "job poller: unhandled error in poll cycle")), POLL_INTERVAL_MS)
  logger.info("job poller started")
}

async function rerunInterruptedJobs(directBackend: DirectBackend) {
  const interrupted = await db.query.jobs.findMany({ where: isNull(jobs.failedAt) })
  if (interrupted.length === 0) return

  logger.info({ count: interrupted.length }, "rerunning jobs interrupted by restart")
  for (const job of interrupted) {
    const rerun = Date.now() - job.createdAt.getTime() > JOB_MAX_AGE_MS ? purgeJob(job) : directBackend.transcribe(job.attachmentUrl).then((result) => processJobResult(job, result))
    rerun.catch((err) => logger.error({ err, jobId: job.id }, "failed to rerun job"))
  }
}

async function pollPendingJobs(queuedBackend: QueuedBackend) {
  const cutoff = new Date(Date.now() - POLL_AFTER_SUBMIT_MS)
  const pending = await db.query.jobs.findMany({ where: and(lt(jobs.createdAt, cutoff), isNull(jobs.failedAt)) })
  if (pending.length === 0) return

  logger.info({ count: pending.length }, "polling pending jobs")
  await Promise.allSettled(pending.map((job) => pollJob(queuedBackend, job)))
}

async function pollJob(queuedBackend: QueuedBackend, job: Job) {
  const ageMs = Date.now() - job.createdAt.getTime()

  let result: TranscriptionResult | null
  try {
    result = await queuedBackend.poll(job.id)
  } catch (err) {
    logger.error({ err, jobId: job.id, ageMs }, "failed to fetch job status")
    if (ageMs > JOB_MAX_AGE_MS) await purgeJob(job)
    return
  }

  logger.debug({ jobId: job.id, status: result?.status ?? "running", ageMs }, "polled job")

  if (!result) {
    if (ageMs > JOB_MAX_AGE_MS) await purgeJob(job)
    return
  }

  try {
    await processJobResult(job, result)
  } catch (err) {
    logger.error({ err, jobId: job.id }, "failed to process job result")
  }
}

async function purgeJob(job: Job) {
  logger.warn({ jobId: job.id }, "purging stale job")
  await processJobResult(job, { status: "failed", reason: "timed out" })
}
