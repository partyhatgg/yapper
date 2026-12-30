import { env } from "node:process"
import type { APIEmbed, Guild } from "discord.js"
import { logger } from "@/util/logger"
import { guildsGauge, usersGauge } from "@/util/metrics"

export async function reportGuildChange(guild: Guild, embed: APIEmbed) {
  const guilds = guild.client.guilds.cache
  guildsGauge.record(guilds.size)
  usersGauge.record(guilds.reduce((sum, g) => sum + g.memberCount, 0))

  if (!env.GUILD_LOG_WEBHOOK_URL) return

  await fetch(env.GUILD_LOG_WEBHOOK_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ embeds: [{ ...embed, timestamp: new Date().toISOString() }] })
  }).catch((err) => logger.warn({ err, guildId: guild.id }, "Failed to post guild log webhook"))
}
