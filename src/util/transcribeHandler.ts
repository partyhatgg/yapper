import type { MessageContextMenuCommandInteraction } from "discord.js"
import { MessageFlags, messageLink } from "discord.js"
import { and, eq, isNull } from "drizzle-orm"
import { db } from "@/db/index"
import { ignoredUsers, jobs, transcriptions } from "@/db/schema"
import { logger } from "@/util/logger"
import { resolveMessageSource } from "@/util/resolveMessageSource"
import { queueTranscription } from "@/util/transcription"

export async function handleTranscribeCommand(interaction: MessageContextMenuCommandInteraction, ephemeral: boolean) {
  await interaction.deferReply({ ...(ephemeral && { flags: MessageFlags.Ephemeral }) })

  const target = interaction.targetMessage
  const source = await resolveMessageSource(target, interaction.client)
  if (!source) {
    await interaction.editReply("This message has no audio attachment to transcribe.")
    return
  }

  const { attachmentUrl, originalMessageId, originalAuthorId } = source

  if (originalAuthorId && originalAuthorId !== interaction.user.id) {
    const ignored = await db.query.ignoredUsers.findFirst({
      where: eq(ignoredUsers.userId, originalAuthorId)
    })
    if (ignored && (ignored.type === "CONTEXT_MENU" || ignored.type === "ALL")) {
      await interaction.editReply("This user has opted out of transcription.")
      return
    }
  }

  if (!ephemeral) {
    const [existing, inProgress] = await Promise.all([
      db.query.transcriptions.findFirst({ where: eq(transcriptions.messageId, originalMessageId) }),
      db.query.jobs.findFirst({ where: and(eq(jobs.originalMessageId, originalMessageId), isNull(jobs.failedAt)) })
    ])

    if (inProgress) {
      logger.info({ originalMessageId, jobId: inProgress.id }, "transcription already in progress")
      await interaction.editReply("This message is already being transcribed — the result will appear shortly.")
      return
    }

    if (existing) {
      const guildId = interaction.guildId ?? "@me"
      const url = existing.threadId ? messageLink(existing.threadId, existing.threadId, guildId) : messageLink(interaction.channelId, existing.replyMessageId ?? originalMessageId, guildId)
      await interaction.editReply(`This message has already been transcribed: ${url}`)
      return
    }
  }

  const deferred = await interaction.fetchReply()

  try {
    const queued = await queueTranscription({
      attachmentUrl,
      originalMessageId,
      guildId: interaction.guildId,
      channelId: interaction.channelId,
      interactionToken: interaction.token,
      messageId: deferred.id,
      writeToDb: !ephemeral
    })
    if (!queued) await interaction.editReply("This message has already been transcribed or is in progress.")
  } catch (err) {
    logger.error({ err, originalMessageId }, "failed to queue transcription")
    await interaction.editReply("Sorry, failed to start transcription.")
  }
}
