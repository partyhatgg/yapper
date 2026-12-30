# Yapper

A Discord bot that transcribes voice messages using Whisper large-v3-turbo, via Runpod or OpenRouter.

## Features

- **Auto-transcription** — automatically transcribes Discord native voice messages in guilds that have it enabled
- **Context menu commands** — "Transcribe" (public) and "Transcribe Privately" (ephemeral) on any message
- **User-installable** — context menu commands work in any server, even without bot presence
- **Long transcription handling** — threads for threadable channels, `.txt` file attachment fallback elsewhere
- **Opt-out** — users can toggle themselves out of transcription globally via `/yapper ignore`

## Stack

- [discord.js](https://discord.js.org/) + [@hijuno/botkit](https://jsr.io/@hijuno/botkit) for command handling
- [Drizzle ORM](https://orm.drizzle.team/) + PostgreSQL for persistence
- [Hono](https://hono.dev/) for the webhook HTTP server
- [Pino](https://getpino.io/) for logging
- [OpenTelemetry](https://opentelemetry.io/) (OTLP) for metrics
- [Biome](https://biomejs.dev/) for linting and formatting

## Commands

| Command | Description |
|---|---|
| `/yapper ping` | Latency check |
| `/yapper ignore` | Toggle opt-out of transcription (global) |
| `/yapper config auto-transcript-voice-messages` | Enable/disable auto-transcription for the guild (requires Manage Guild) |
| "Transcribe" (message menu) | Transcribe a voice message publicly |
| "Transcribe Privately" (message menu) | Transcribe a voice message ephemerally |

## Setup

### Prerequisites

- [mise](https://mise.jdx.dev) (installs the Node.js and pnpm versions pinned in `mise.toml`)
- PostgreSQL database
- Discord bot token + application
- One of: a Runpod account with a Faster Whisper async endpoint, or an OpenRouter API key

### Environment Variables

Create a `.env` file based on `.env.example`:

```env
NODE_ENV=development
TOKEN=                        # Discord bot token
CLIENT_ID=                    # Discord application ID
DATABASE_URL=                 # PostgreSQL connection string
PORT=3000                     # Hono server port

# Transcription
TRANSCRIPTION_BACKEND=runpod  # runpod or openrouter

# OpenRouter backend
OPENROUTER_API_KEY=           # OpenRouter API key
OPENROUTER_MODEL=             # Optional, defaults to openai/whisper-large-v3-turbo

# Runpod backend
RUNPOD_ENDPOINT_ID=           # Async endpoint ID (LARGEV3/turbo)
RUNPOD_API_KEY=               # Runpod API key
CALLBACK_URL=                 # Publicly reachable base URL of this server (used for Runpod webhooks)

# Observability (optional)
OTEL_EXPORTER_OTLP_ENDPOINT=  # OTLP collector endpoint
GUILD_LOG_WEBHOOK_URL=        # Discord webhook for guild join/leave logs
```

### Installation

```bash
mise install
pnpm install
pnpm migrate
pnpm run dev
```

### Production

```bash
pnpm build
pnpm start
```

## Development

```bash
pnpm dev
```

### Local Database

```bash
docker run --name mydb -e POSTGRES_PASSWORD=mysecretpassword -p 5432:5432 -d postgres
```

Then run migrations:

```bash
pnpm migrate
```

### Local Webhook Tunnel

Only needed for the Runpod backend. Runpod needs a publicly reachable URL to POST transcription results back to. Use a tunnel for local development:

https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/get-started/create-local-tunnel

Set `CALLBACK_URL` in your `.env` to the tunnel's base URL (e.g. `https://<tunnel-subdomain>.trycloudflare.com`).
