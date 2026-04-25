import { Redis } from 'ioredis'
import fp from 'fastify-plugin'
import type { FastifyPluginAsync } from 'fastify'
import { config } from '../config.js'

const LIST_PREFIX = 'articles:list:'
const DETAIL_PREFIX = 'article:detail:'

let client: Redis | null = null

function isReady(r: Redis | null): boolean {
  return r !== null && r.status === 'ready'
}

async function safeGet(key: string): Promise<string | null> {
  if (!isReady(client)) return null
  try {
    return await client!.get(key)
  } catch {
    return null
  }
}

async function safeSet(key: string, value: string, ttlSeconds: number): Promise<void> {
  if (!isReady(client)) return
  try {
    await client!.set(key, value, 'EX', ttlSeconds)
  } catch {
    /* Redis down — skip cache */
  }
}

async function safeDel(...keys: string[]): Promise<void> {
  if (!isReady(client) || keys.length === 0) return
  try {
    await client!.del(...keys)
  } catch {
    /* ignore */
  }
}

async function clearArticleListKeys(): Promise<void> {
  if (!isReady(client)) return
  try {
    const stream = client!.scanStream({ match: `${LIST_PREFIX}*`, count: 100 })
    const keys: string[] = []
    for await (const batch of stream) {
      keys.push(...(batch as string[]))
    }
    if (keys.length) await client!.del(...keys)
  } catch {
    /* ignore */
  }
}

const redisPlugin: FastifyPluginAsync = async (fastify) => {
  try {
    const r = new Redis(config.redisUrl, {
      maxRetriesPerRequest: 2,
      enableOfflineQueue: false,
      lazyConnect: false,
      retryStrategy(times: number) {
        if (times > 3) return null
        return Math.min(times * 200, 2000)
      },
    })
    r.on('error', (err: Error) => {
      fastify.log.warn({ err }, 'Redis error')
    })
    await r.ping()
    client = r
    fastify.log.info('Redis connected')
  } catch (err) {
    client = null
    fastify.log.warn({ err }, 'Redis unavailable — continuing without cache')
  }

  fastify.decorate('cache', {
    articlesListKey(page: number, limit: number, category: string, search: string) {
      return `${LIST_PREFIX}${page}:${limit}:${category}:${search}`
    },
    articleDetailKey(slug: string) {
      return `${DETAIL_PREFIX}${slug}`
    },
    async getJson<T>(key: string): Promise<T | null> {
      const raw = await safeGet(key)
      if (!raw) return null
      try {
        return JSON.parse(raw) as T
      } catch {
        return null
      }
    },
    async setJson(key: string, value: unknown, ttlSeconds: number) {
      await safeSet(key, JSON.stringify(value), ttlSeconds)
    },
    async clearArticleLists() {
      await clearArticleListKeys()
    },
    async clearArticleDetail(slug: string) {
      await safeDel(`${DETAIL_PREFIX}${slug}`)
    },
  })

  fastify.addHook('onClose', async () => {
    if (client) {
      try {
        await client.quit()
      } catch {
        client.disconnect()
      }
      client = null
    }
  })
}

export default fp(redisPlugin, { name: 'redis-cache' })

declare module 'fastify' {
  interface FastifyInstance {
    cache: {
      articlesListKey(page: number, limit: number, category: string, search: string): string
      articleDetailKey(slug: string): string
      getJson<T>(key: string): Promise<T | null>
      setJson(key: string, value: unknown, ttlSeconds: number): Promise<void>
      clearArticleLists(): Promise<void>
      clearArticleDetail(slug: string): Promise<void>
    }
  }
}
