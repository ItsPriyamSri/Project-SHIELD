import { fileURLToPath } from 'node:url'
import { z } from 'zod'

// Relative defaults resolve from the repo root, whatever the process cwd is.
const fromRoot = (p: string) => fileURLToPath(new URL(`../../${p}`, import.meta.url))

// All configuration comes from env vars, validated once at startup.
const bool = z.enum(['0', '1', 'true', 'false']).transform((v) => v === '1' || v === 'true')

const Env = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(8080),
  DATABASE_URL: z.string().default('postgres://shield:shield@127.0.0.1:5432/shield'),
  PUBLIC_URL: z.string().url().default('http://localhost:5173'),
  SESSION_DAYS: z.coerce.number().default(30),
  SIGNING_SECRET: z.string().min(16).default('dev-only-signing-secret-change-me'),

  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  AUTH_DEV_LOGIN: bool.default(false),

  STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  STORAGE_DIR: z.string().default(fromRoot('data/uploads')),
  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().default('auto'),
  S3_BUCKET: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  IMPORT_DIR: z.string().default('/import'),
  SERVE_WEB: bool.default(false),

  MODEL_PATH: z.string().default(fromRoot('models/sscd_disc_mixup.onnx')),

  TINYFISH_API_KEY: z.string().optional(),
  YOUTUBE_API_KEY: z.string().optional(),
  SERPAPI_API_KEY: z.string().optional(),
  LLM_BASE_URL: z.string().url().optional(),
  LLM_API_KEY: z.string().optional(),
  LLM_MODEL: z.string().default('gpt-4o-mini'),
  FIXTURE_SOURCES: bool.default(false),

  // Matching thresholds: tuned by the robustness suite (server/test/robustness.test.ts).
  VISUAL_MIN: z.coerce.number().default(0.6),
  NEIGHBOUR_FLOOR: z.coerce.number().default(0.5),
  ALIGN_MIN_SECONDS: z.coerce.number().default(15),

  MAX_UPLOAD_BYTES: z.coerce.number().default(2 * 1024 ** 3),
  MAX_VIDEO_SECONDS: z.coerce.number().default(4 * 3600),
  DAILY_SCANS: z.coerce.number().default(20),
})

const parsed = Env.safeParse(process.env)
if (!parsed.success) {
  console.error(JSON.stringify({ level: 'fatal', msg: 'invalid env', issues: parsed.error.issues }))
  process.exit(1)
}
export const config = parsed.data
export const isProd = config.NODE_ENV === 'production'

if (isProd && config.SIGNING_SECRET.startsWith('dev-only')) {
  console.error(JSON.stringify({ level: 'fatal', msg: 'SIGNING_SECRET must be set in production' }))
  process.exit(1)
}
if (isProd && (config.AUTH_DEV_LOGIN || config.FIXTURE_SOURCES)) {
  console.error(JSON.stringify({ level: 'fatal', msg: 'AUTH_DEV_LOGIN/FIXTURE_SOURCES are not allowed in production' }))
  process.exit(1)
}
if (isProd && !(config.GOOGLE_CLIENT_ID && config.GOOGLE_CLIENT_SECRET)) {
  console.error(JSON.stringify({ level: 'fatal', msg: 'GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET are required in production (the only sign-in method)' }))
  process.exit(1)
}
if (config.STORAGE_DRIVER === 's3' && !(config.S3_ENDPOINT && config.S3_BUCKET && config.S3_ACCESS_KEY_ID && config.S3_SECRET_ACCESS_KEY)) {
  console.error(JSON.stringify({ level: 'fatal', msg: 'STORAGE_DRIVER=s3 needs S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY' }))
  process.exit(1)
}
if (isProd && new URL(config.PUBLIC_URL).hostname === 'localhost') {
  console.error(JSON.stringify({ level: 'warn', msg: 'PUBLIC_URL is localhost in production: OAuth redirects and the CSRF origin check will only accept localhost' }))
}
