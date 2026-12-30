import { serve } from "@hono/node-server"
import { and, eq, isNull } from "drizzle-orm"
import { Hono } from "hono"
import { db } from "@/db/index"
import { jobs } from "@/db/schema"
import { processJobResult } from "@/util/jobProcessor"
import { logger } from "@/util/logger"
import { parseRunpodStatus, type RunpodJobStatus } from "@/util/runpod"

export function startServer(port: number) {
  const app = new Hono()

  app.post("/webhook/runpod", async (c) => {
    let body: RunpodJobStatus
    try {
      body = await c.req.json()
    } catch {
      return c.json({ error: "invalid json" }, 400)
    }

    logger.info({ jobId: body.id, status: body.status }, "received RunPod webhook")

    const job = await db.query.jobs.findFirst({ where: and(eq(jobs.id, body.id), isNull(jobs.failedAt)) })
    if (!job) {
      logger.warn({ jobId: body.id }, "job not found, may have already been processed by poller")
      return c.json({ error: "job not found" }, 404)
    }

    const result = parseRunpodStatus(body)
    if (result) await processJobResult(job, result)
    return c.json({ ok: true })
  })

  serve({ fetch: app.fetch, port }, (info) => {
    logger.info(`Hono server listening on ${info.address}:${info.port}`)
  })
}
