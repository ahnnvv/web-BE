import 'dotenv/config'

function required(name: string): string {
  const v = process.env[name]
  if (!v) throw new Error(`Missing required env: ${name}`)
  return v
}

/**
 * Cho @fastify/cors: `true` = phản chiếu Origin của request (hợp credentials).
 * Nếu ALLOWED_ORIGIN là danh sách cách nhau bởi dấu phẩy → chỉ các origin đó (ví dụ FE + BO).
 */
export function getCorsOrigin(): boolean | string | string[] {
  const raw = (process.env.ALLOWED_ORIGIN ?? '*').trim()
  if (!raw || raw === '*') return true
  const parts = raw.split(',').map((s) => s.trim()).filter(Boolean)
  if (parts.length === 0) return true
  if (parts.length === 1) return parts[0]!
  return parts
}

export const config = {
  port: Number(process.env.PORT) || 4000,
  databaseUrl: required('DATABASE_URL'),
  redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6379',
  jwtSecret: required('JWT_SECRET'),
  r2: {
    accountId: required('R2_ACCOUNT_ID'),
    accessKeyId: required('R2_ACCESS_KEY_ID'),
    secretAccessKey: required('R2_SECRET_ACCESS_KEY'),
    bucket: required('R2_BUCKET_NAME'),
    publicUrl: required('R2_PUBLIC_URL').replace(/\/$/, ''),
  },
  meilisearch: {
    host: process.env.MEILISEARCH_HOST ?? 'http://localhost:7700',
    apiKey: process.env.MEILISEARCH_API_KEY ?? '',
  },
} as const
