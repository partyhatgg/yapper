import type { SubcommandGroup } from "@hijuno/botkit"
import { SlashCommandSubcommandGroupBuilder } from "discord.js"

export default {
  data: new SlashCommandSubcommandGroupBuilder().setName("ignore").setDescription("Configure how Yapper processes your voice messages")
} satisfies SubcommandGroup
