import type { ContextMenuCommand } from "@hijuno/botkit"
import { ApplicationCommandType, ApplicationIntegrationType, ContextMenuCommandBuilder, InteractionContextType, type MessageContextMenuCommandInteraction } from "discord.js"
import { handleTranscribeCommand } from "@/util/transcribeHandler"

export default {
  data: new ContextMenuCommandBuilder()
    .setType(ApplicationCommandType.Message)
    .setName("Transcribe Privately")
    .setIntegrationTypes(ApplicationIntegrationType.GuildInstall, ApplicationIntegrationType.UserInstall)
    .setContexts(InteractionContextType.Guild, InteractionContextType.BotDM, InteractionContextType.PrivateChannel),

  async execute(interaction: MessageContextMenuCommandInteraction) {
    await handleTranscribeCommand(interaction, true)
  }
} satisfies ContextMenuCommand
