import path from 'node:path'

const env = process.env

/**
 * selfhosted: one venue, on the venue's own machine, no sign-in by default.
 * hosted: many venues on our server, each behind sign-in.
 */
export type Mode = 'selfhosted' | 'hosted'

export const config = {
  mode: (env.PUNTERS_MODE === 'hosted' ? 'hosted' : 'selfhosted') as Mode,
  port: Number(env.PORT ?? 4400),
  host: env.HOST ?? '0.0.0.0',
  // Beside the code by default, wherever the server is started from.
  dataDir: path.resolve(env.PUNTERS_DATA ?? path.join(import.meta.dirname, '../../data')),
  /** Built web app, served by this process when present. */
  webDir: path.resolve(env.PUNTERS_WEB ?? path.join(import.meta.dirname, '../../web/dist')),
  /** Largest upload accepted, in megabytes. */
  maxUploadMb: Number(env.PUNTERS_MAX_UPLOAD_MB ?? 200),
  anthropicKey: env.ANTHROPIC_API_KEY ?? '',
  openaiKey: env.OPENAI_API_KEY ?? '',
  geminiKey: env.GEMINI_API_KEY ?? env.GOOGLE_API_KEY ?? '',
  version: '2.0.0-alpha.0',
}

export const mediaDir = () => path.join(config.dataDir, 'media')
