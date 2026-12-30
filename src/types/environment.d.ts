declare global {
  namespace NodeJS {
    interface ProcessEnv {
      NODE_ENV: "development" | "production"
      TOKEN: string
      CLIENT_ID: string
      DATABASE_URL: string
      PORT?: string
      TRANSCRIPTION_BACKEND?: string
      RUNPOD_ENDPOINT_ID?: string
      RUNPOD_API_KEY?: string
      CALLBACK_URL?: string
      OPENROUTER_API_KEY?: string
      OPENROUTER_MODEL?: string
      OTEL_EXPORTER_OTLP_ENDPOINT?: string
      GUILD_LOG_WEBHOOK_URL?: string
    }
  }
}

export {}
