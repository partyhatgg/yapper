import type { Guild } from "discord.js"
import { logger } from "@/util/logger"
import { reportGuildChange } from "@/util/reportGuildChange"

export async function handleGuildCreate(guild: Guild) {
  logger.info({ guildId: guild.id, guildName: guild.name, memberCount: guild.memberCount }, "Joined guild")

  await reportGuildChange(guild, {
    title: "Joined a new server",
    color: 0x57f287,
    fields: [
      { name: "Name", value: guild.name, inline: true },
      { name: "ID", value: guild.id, inline: true },
      { name: "Members", value: guild.memberCount.toString(), inline: true }
    ]
  })
}
