import type { SubcommandGroup } from "@hijuno/botkit"
import { SlashCommandSubcommandGroupBuilder } from "discord.js"

export default {
  data: new SlashCommandSubcommandGroupBuilder().setName("config").setDescription("Configure Yapper for this server")
} satisfies SubcommandGroup
