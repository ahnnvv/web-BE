import type { FastifyPluginAsync } from 'fastify'
import slugify from 'slugify'
import { z } from 'zod'
import { prisma } from '../../lib/prisma.js'
import { sanitizeArticleHtml } from '../../services/sanitize.js'
import { deleteArticleFromSearch, syncArticleToSearch } from '../../services/search.js'

const articleBodySchema = z.object({
  title: z.string().min(1),
  slug: z.string().min(1).optional(),
  excerpt: z.string().min(1),
  thumbnailUrl: z.string().url(),
  htmlContent: z.string(),
  itemA: z.string().min(1),
  itemB: z.string().min(1),
  categoryId: z.number().int().positive(),
  metaTitle: z.string().optional(),
  metaDescription: z.string().optional(),
  published: z.boolean(),
})

function finalSlug(title: string, input?: string) {
  const s = (input?.trim() || slugify(title, { lower: true, strict: true, trim: true })).replace(
    /^-+|-+$/g,
    '',
  )
  return s.length ? s : slugify(title, { lower: true, strict: true })
}

function toAdminResponse(a: {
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
  categoryId: number
  published: boolean
  viewCount: number
  createdAt: Date
  updatedAt: Date
  category: { name: string; slug: string }
}) {
  return {
    id: a.id,
    title: a.title,
    slug: a.slug,
    excerpt: a.excerpt,
    thumbnailUrl: a.thumbnailUrl,
    htmlContent: a.htmlContent,
    itemA: a.itemA,
    itemB: a.itemB,
    metaTitle: a.metaTitle,
    metaDescription: a.metaDescription,
    categoryId: a.categoryId,
    published: a.published,
    viewCount: a.viewCount,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
    category: { name: a.category.name, slug: a.category.slug },
  }
}

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
})

const adminArticlesRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.addHook('preHandler', fastify.verifyAdmin)

  fastify.get('/', async (request, reply) => {
    const parsed = listQuerySchema.safeParse(request.query)
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid query parameters' })
    }
    const { page, limit } = parsed.data

    const [total, articles] = await Promise.all([
      prisma.article.count(),
      prisma.article.findMany({
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { updatedAt: 'desc' },
        include: { category: { select: { name: true, slug: true } } },
      }),
    ])

    const totalPages = Math.max(1, Math.ceil(total / limit))
    return {
      data: articles.map(toAdminResponse),
      pagination: { page, limit, total, totalPages },
    }
  })

  fastify.get<{ Params: { id: string } }>('/:id', async (request, reply) => {
    const id = Number(request.params.id)
    if (!Number.isInteger(id) || id < 1) {
      return reply.status(400).send({ error: 'Invalid article id' })
    }

    const article = await prisma.article.findUnique({
      where: { id },
      include: { category: { select: { name: true, slug: true } } },
    })
    if (!article) {
      return reply.status(404).send({ error: 'Article not found' })
    }

    return toAdminResponse(article)
  })

  fastify.post('/', async (request, reply) => {
    const parsed = articleBodySchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid request body' })
    }
    const body = parsed.data
    const slug = finalSlug(body.title, body.slug)
    const htmlContent = sanitizeArticleHtml(body.htmlContent)

    let article
    try {
      article = await prisma.article.create({
        data: {
          title: body.title,
          slug,
          excerpt: body.excerpt,
          thumbnailUrl: body.thumbnailUrl,
          htmlContent,
          itemA: body.itemA,
          itemB: body.itemB,
          categoryId: body.categoryId,
          metaTitle: body.metaTitle ?? null,
          metaDescription: body.metaDescription ?? null,
          published: body.published,
        },
        include: { category: { select: { name: true, slug: true } } },
      })
    } catch (e: unknown) {
      const code = e && typeof e === 'object' && 'code' in e ? (e as { code: string }).code : ''
      if (code === 'P2002') {
        return reply.status(409).send({ error: 'Slug already exists' })
      }
      throw e
    }

    if (article.published) {
      void syncArticleToSearch({
        id: article.id,
        title: article.title,
        slug: article.slug,
        excerpt: article.excerpt,
        itemA: article.itemA,
        itemB: article.itemB,
        categoryName: article.category.name,
        categorySlug: article.category.slug,
      })
    } else {
      void deleteArticleFromSearch(article.id)
    }

    await fastify.cache.clearArticleLists()

    return toAdminResponse(article)
  })

  fastify.put<{ Params: { id: string } }>('/:id', async (request, reply) => {
    const id = Number(request.params.id)
    if (!Number.isInteger(id) || id < 1) {
      return reply.status(400).send({ error: 'Invalid article id' })
    }

    const existing = await prisma.article.findUnique({ where: { id } })
    if (!existing) {
      return reply.status(404).send({ error: 'Article not found' })
    }

    const parsed = articleBodySchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid request body' })
    }
    const body = parsed.data
    const slug = finalSlug(body.title, body.slug)
    const htmlContent = sanitizeArticleHtml(body.htmlContent)

    let article
    try {
      article = await prisma.article.update({
        where: { id },
        data: {
          title: body.title,
          slug,
          excerpt: body.excerpt,
          thumbnailUrl: body.thumbnailUrl,
          htmlContent,
          itemA: body.itemA,
          itemB: body.itemB,
          categoryId: body.categoryId,
          metaTitle: body.metaTitle ?? null,
          metaDescription: body.metaDescription ?? null,
          published: body.published,
        },
        include: { category: { select: { name: true, slug: true } } },
      })
    } catch (e: unknown) {
      const code = e && typeof e === 'object' && 'code' in e ? (e as { code: string }).code : ''
      if (code === 'P2002') {
        return reply.status(409).send({ error: 'Slug already exists' })
      }
      throw e
    }

    if (existing.slug !== article.slug) {
      await fastify.cache.clearArticleDetail(existing.slug)
    }
    await fastify.cache.clearArticleDetail(article.slug)

    if (article.published) {
      void syncArticleToSearch({
        id: article.id,
        title: article.title,
        slug: article.slug,
        excerpt: article.excerpt,
        itemA: article.itemA,
        itemB: article.itemB,
        categoryName: article.category.name,
        categorySlug: article.category.slug,
      })
    } else {
      void deleteArticleFromSearch(article.id)
    }

    await fastify.cache.clearArticleLists()

    return toAdminResponse(article)
  })

  fastify.delete<{ Params: { id: string } }>('/:id', async (request, reply) => {
    const id = Number(request.params.id)
    if (!Number.isInteger(id) || id < 1) {
      return reply.status(400).send({ error: 'Invalid article id' })
    }

    const existing = await prisma.article.findUnique({ where: { id } })
    if (!existing) {
      return reply.status(404).send({ error: 'Article not found' })
    }

    await prisma.article.delete({ where: { id } })
    void deleteArticleFromSearch(id)
    await fastify.cache.clearArticleDetail(existing.slug)
    await fastify.cache.clearArticleLists()

    return reply.code(204).send()
  })
}

export default adminArticlesRoutes
