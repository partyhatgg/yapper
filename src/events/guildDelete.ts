import type { Guild } from "discord.js"
import { logger } from "@/util/logger"
import { reportGuildChange } from "@/util/reportGuildChange"

export async function handleGuildDelete(guild: Guild) {
  // Ignore unavailable guilds (outage, not a real leave)
  if (!guild.available) return

  logger.info({ guildId: guild.id, guildName: guild.name }, "Left guild")

  await reportGuildChange(guild, {
    title: "Left a server",
    color: 0xed4245,
    fields: [
      { name: "Name", value: guild.name, inline: true },
      { name: "ID", value: guild.id, inline: true }
    ]
  })
}
