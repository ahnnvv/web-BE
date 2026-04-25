import type { FastifyPluginAsync } from 'fastify'
import { prisma } from '../../lib/prisma.js'

const publicCategoriesRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/', async () => {
    const categories = await prisma.category.findMany({
      orderBy: { id: 'asc' },
      select: { id: true, name: true, slug: true },
    })

    const counts = await prisma.article.groupBy({
      by: ['categoryId'],
      where: { published: true },
      _count: { _all: true },
    })
    const byCat = new Map(counts.map((c) => [c.categoryId, c._count._all]))

    return {
      data: categories.map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        articleCount: byCat.get(c.id) ?? 0,
      })),
    }
  })
}

export default publicCategoriesRoutes
