import type { Subcommand } from "@hijuno/botkit"
import { SlashCommandSubcommandBuilder } from "discord.js"
import { toggleIgnore } from "@/util/toggleIgnore"

export default {
  data: new SlashCommandSubcommandBuilder().setName("auto_transcription").setDescription("Prevent your voice messages from being auto-transcribed in servers"),

  async execute(interaction) {
    await toggleIgnore(interaction, "AUTO_TRANSCRIPTION", "Auto-transcription of your voice messages is now **enabled**.", "Your voice messages will no longer be auto-transcribed.")
  }
} satisfies Subcommand
