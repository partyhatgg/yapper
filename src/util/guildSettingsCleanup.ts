import { and, inArray, isNotNull, isNull, lt, notInArray } from "drizzle-orm"
import { client } from "@/client"
import { db } from "@/db/index"
import { autoTranscriptVoiceMessages } from "@/db/schema"
import { logger } from "@/util/logger"

const DAY_MS = 24 * 60 * 60 * 1000
const RETENTION_MS = 45 * DAY_MS

export function startGuildSettingsCleanup() {
  const run = () => cleanGuildSettings([...client.guilds.cache.keys()]).catch((err) => logger.error({ err }, "guild settings cleanup failed"))
  run()
  setInterval(run, DAY_MS)
}

export async function cleanGuildSettings(currentGuildIds: string[]) {
  if (currentGuildIds.length === 0) {
    logger.warn("bot is in no guilds, skipping guild settings cleanup")
    return
  }

  await db
    .update(autoTranscriptVoiceMessages)
    .set({ removedAt: null })
    .where(and(isNotNull(autoTranscriptVoiceMessages.removedAt), inArray(autoTranscriptVoiceMessages.guildId, currentGuildIds)))
  await db
    .update(autoTranscriptVoiceMessages)
    .set({ removedAt: new Date() })
    .where(and(isNull(autoTranscriptVoiceMessages.removedAt), notInArray(autoTranscriptVoiceMessages.guildId, currentGuildIds)))
  const deleted = await db
    .delete(autoTranscriptVoiceMessages)
    .where(lt(autoTranscriptVoiceMessages.removedAt, new Date(Date.now() - RETENTION_MS)))
    .returning({ guildId: autoTranscriptVoiceMessages.guildId })

  if (deleted.length > 0) logger.info({ count: deleted.length }, "deleted settings of removed guilds")
}
