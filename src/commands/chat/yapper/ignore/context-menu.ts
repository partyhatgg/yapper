import type { Subcommand } from "@hijuno/botkit"
import { SlashCommandSubcommandBuilder } from "discord.js"
import { toggleIgnore } from "@/util/toggleIgnore"

export default {
  data: new SlashCommandSubcommandBuilder().setName("context_menu").setDescription("Prevent others from transcribing your messages via the context menu"),

  async execute(interaction) {
    await toggleIgnore(interaction, "CONTEXT_MENU", "Context menu transcription by others is now **allowed**.", "Others can no longer transcribe your messages via context menu.")
  }
} satisfies Subcommand
