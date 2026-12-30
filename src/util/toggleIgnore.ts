import { type ChatInputCommandInteraction, MessageFlags } from "discord.js"
import { eq } from "drizzle-orm"
import { db } from "@/db/index"
import { ignoredUsers } from "@/db/schema"

export async function toggleIgnore(interaction: ChatInputCommandInteraction, type: typeof ignoredUsers.$inferSelect.type, allowedMessage: string, ignoredMessage: string) {
  const userId = interaction.user.id
  const existing = await db.query.ignoredUsers.findFirst({ where: eq(ignoredUsers.userId, userId) })

  if (existing?.type === type) {
    await db.delete(ignoredUsers).where(eq(ignoredUsers.userId, userId))
    await interaction.reply({ content: allowedMessage, flags: MessageFlags.Ephemeral })
    return
  }

  await db.insert(ignoredUsers).values({ userId, type }).onConflictDoUpdate({ target: ignoredUsers.userId, set: { type } })
  await interaction.reply({ content: ignoredMessage, flags: MessageFlags.Ephemeral })
}
