import type { Subcommand } from "@hijuno/botkit"
import { SlashCommandSubcommandBuilder } from "discord.js"
import { toggleIgnore } from "@/util/toggleIgnore"

export default {
  data: new SlashCommandSubcommandBuilder().setName("all").setDescription("Prevent all transcription of your messages (you can still transcribe your own)"),

  async execute(interaction) {
    await toggleIgnore(interaction, "ALL", "All transcription of your messages is now **allowed**.", "Your messages will no longer be transcribed by anyone else.")
  }
} satisfies Subcommand
