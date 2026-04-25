import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import { prisma } from '../../lib/prisma.js'
import { searchArticleIds } from '../../services/search.js'

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(12),
  category: z.string().optional(),
  search: z.string().optional(),
})

function mapListArticle(
  a: {
    id: number
    title: string
    slug: string
    excerpt: string
    thumbnailUrl: string
    itemA: string
    itemB: string
    viewCount: number
    createdAt: Date
    category: { name: string; slug: string }
  },
) {
  return {
    id: a.id,
    title: a.title,
    slug: a.slug,
    excerpt: a.excerpt,
    thumbnailUrl: a.thumbnailUrl,
    itemA: a.itemA,
    itemB: a.itemB,
    category: { name: a.category.name, slug: a.category.slug },
    viewCount: a.viewCount,
    createdAt: a.createdAt.toISOString(),
  }
}

const publicArticlesRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/', async (request, reply) => {
    const parsed = listQuerySchema.safeParse(request.query)
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid query parameters' })
    }
    const { page, limit, category, search } = parsed.data
    const categorySlug = category?.trim() || ''
    const searchQ = search?.trim() || ''

    const cacheKey = fastify.cache.articlesListKey(page, limit, categorySlug, searchQ)
    const cached = await fastify.cache.getJson<{
      data: ReturnType<typeof mapListArticle>[]
      pagination: { page: number; limit: number; total: number; totalPages: number }
    }>(cacheKey)
    if (cached) return cached

    const baseWhere = {
      published: true,
      ...(categorySlug
        ? { category: { slug: categorySlug } }
        : {}),
    }

    if (searchQ.length > 0) {
      const ms = await searchArticleIds({
        q: searchQ,
        categorySlug: categorySlug || undefined,
        limit,
        offset: (page - 1) * limit,
      })

      if (ms !== null) {
        const total = ms.estimatedTotalHits
        const totalPages = Math.max(1, Math.ceil(total / limit))

        if (ms.ids.length === 0) {
          const body = {
            data: [] as ReturnType<typeof mapListArticle>[],
            pagination: { page, limit, total, totalPages },
          }
          await fastify.cache.setJson(cacheKey, body, 600)
          return body
        }

        const rows = await prisma.article.findMany({
          where: {
            id: { in: ms.ids },
            published: true,
          },
          include: { category: { select: { name: true, slug: true } } },
        })
        const byId = new Map(rows.map((r) => [r.id, r]))
        const ordered = ms.ids.map((id) => byId.get(id)).filter(Boolean) as typeof rows
        const body = {
          data: ordered.map(mapListArticle),
          pagination: { page, limit, total, totalPages },
        }
        await fastify.cache.setJson(cacheKey, body, 600)
        return body
      }

      const searchWhere = {
        ...baseWhere,
        OR: [
          { title: { contains: searchQ, mode: 'insensitive' as const } },
          { excerpt: { contains: searchQ, mode: 'insensitive' as const } },
          { itemA: { contains: searchQ, mode: 'insensitive' as const } },
          { itemB: { contains: searchQ, mode: 'insensitive' as const } },
        ],
      }

      const [total, articles] = await Promise.all([
        prisma.article.count({ where: searchWhere }),
        prisma.article.findMany({
          where: searchWhere,
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { createdAt: 'desc' },
          include: { category: { select: { name: true, slug: true } } },
        }),
      ])

      const totalPages = Math.max(1, Math.ceil(total / limit))
      const body = {
        data: articles.map(mapListArticle),
        pagination: { page, limit, total, totalPages },
      }
      await fastify.cache.setJson(cacheKey, body, 600)
      return body
    }

    const [total, articles] = await Promise.all([
      prisma.article.count({ where: baseWhere }),
      prisma.article.findMany({
        where: baseWhere,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { category: { select: { name: true, slug: true } } },
      }),
    ])

    const totalPages = Math.max(1, Math.ceil(total / limit))
    const body = {
      data: articles.map(mapListArticle),
      pagination: { page, limit, total, totalPages },
    }
    await fastify.cache.setJson(cacheKey, body, 600)
    return body
  })

  fastify.get<{ Params: { slug: string } }>('/:slug', async (request, reply) => {
    const slug = request.params.slug
    const cacheKey = fastify.cache.articleDetailKey(slug)

    type CachedBody = {
      id: number
      title: string
      slug: string
      excerpt: string
      thumbnailUrl: string
      htmlContent: string
      itemA: string
      itemB: string
      metaTitle: string | null
      metaDescription: string | null
      category: { name: string; slug: string }
      createdAt: string
    }

    let base = await fastify.cache.getJson<CachedBody>(cacheKey)

    if (!base) {
      const article = await prisma.article.findUnique({
        where: { slug },
        include: { category: { select: { name: true, slug: true } } },
      })

      if (!article || !article.published) {
        return reply.status(404).send({ error: 'Article not found' })
      }

      base = {
        id: article.id,
        title: article.title,
        slug: article.slug,
        excerpt: article.excerpt,
        thumbnailUrl: article.thumbnailUrl,
        htmlContent: article.htmlContent,
        itemA: article.itemA,
        itemB: article.itemB,
        metaTitle: article.metaTitle,
        metaDescription: article.metaDescription,
        category: { name: article.category.name, slug: article.category.slug },
        createdAt: article.createdAt.toISOString(),
      }
      await fastify.cache.setJson(cacheKey, base, 1800)
    }

    try {
      const updated = await prisma.article.update({
        where: { slug, published: true },
        data: { viewCount: { increment: 1 } },
        select: { viewCount: true },
      })
      return { data: { ...base, viewCount: updated.viewCount } }
    } catch {
      await fastify.cache.clearArticleDetail(slug)
      return reply.status(404).send({ error: 'Article not found' })
    }
  })
}

export default publicArticlesRoutes
