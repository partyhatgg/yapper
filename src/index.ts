import { and, eq, isNotNull } from "drizzle-orm"
import { client } from "@/client"
import "@/env"
import { join } from "node:path"
import { env } from "node:process"
import { loadCommands, registerCommands } from "@hijuno/botkit"
import { type Interaction, MessageFlags, Routes } from "discord.js"
import { db } from "@/db/index"
import { jobs } from "@/db/schema"
import { handleGuildCreate } from "@/events/guildCreate"
import { handleGuildDelete } from "@/events/guildDelete"
import { handleMessageCreate } from "@/events/messageCreate"
import { startServer } from "@/server"
import { startGuildSettingsCleanup } from "@/util/guildSettingsCleanup"
import { recoverJobs } from "@/util/jobPoller"
import { logger } from "@/util/logger"
import { queueTranscription } from "@/util/transcription"

startServer(Number(env.PORT ?? 3000))

client.once("clientReady", async () => {
  const { commandMap, builders } = await loadCommands(join(import.meta.dirname, "commands"))

  await registerCommands(env.TOKEN, env.CLIENT_ID, builders)
  client.setCommandMap(commandMap)

  await recoverJobs()
  startGuildSettingsCleanup()

  const application = (await client.rest.get(Routes.currentApplication())) as { approximate_user_install_count?: number }
  logger.info(`Ready as ${client.user?.tag} — ${client.guilds.cache.size} guilds, ${application.approximate_user_install_count ?? 0} user installs`)
})

async function handleInteractionCreate(interaction: Interaction) {
  if (!interaction.isButton() || !interaction.customId.startsWith("retry:")) return

  const jobId = interaction.customId.slice("retry:".length)
  const [job] = await db
    .delete(jobs)
    .where(and(eq(jobs.id, jobId), isNotNull(jobs.failedAt)))
    .returning()
  if (!job) {
    await interaction.reply({ content: "This was already retried or is too old. Use Transcribe on the original message instead.", flags: MessageFlags.Ephemeral })
    return
  }

  await interaction.update({ content: "Transcribing...", components: [] })
  const queued = await queueTranscription({ ...job, interactionToken: interaction.token, messageId: interaction.message.id })
  if (!queued) await interaction.editReply("This message has already been transcribed or is in progress.")
}

// discord.js does not await listeners — a rejected await inside one is an unhandled rejection and kills the process.
client.on("interactionCreate", (interaction) => handleInteractionCreate(interaction).catch((err) => logger.error({ err }, "interactionCreate handler failed")))
client.on("messageCreate", (message) => handleMessageCreate(message).catch((err) => logger.error({ err, messageId: message.id }, "messageCreate handler failed")))
client.on("guildCreate", (guild) => handleGuildCreate(guild))
client.on("guildDelete", (guild) => handleGuildDelete(guild))

client.on("error", (err) => logger.error({ err }, "discord client error"))

client.login(env.TOKEN)
