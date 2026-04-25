import multipart from '@fastify/multipart'
import Fastify from 'fastify'
import { config } from './config.js'
import authPlugin from './plugins/auth.js'
import corsPlugin from './plugins/cors.js'
import redisPlugin from './plugins/redis.js'
import adminArticlesRoutes from './routes/admin/articles.js'
import adminAuthRoutes from './routes/admin/auth.js'
import adminUploadRoutes from './routes/admin/upload.js'
import publicArticlesRoutes from './routes/public/articles.js'
import publicCategoriesRoutes from './routes/public/categories.js'
import { ensureSearchIndex } from './services/search.js'

async function main() {
  const app = Fastify({ logger: true })

  await app.register(corsPlugin)
  await app.register(redisPlugin)
  await app.register(authPlugin)
  await app.register(multipart, {
    limits: { fileSize: 5 * 1024 * 1024 },
  })

  await app.register(
    async (scope) => {
      await scope.register(publicArticlesRoutes, { prefix: '/articles' })
      await scope.register(publicCategoriesRoutes, { prefix: '/categories' })
    },
    { prefix: '/api' },
  )

  await app.register(async (scope) => {
    await scope.register(adminAuthRoutes, { prefix: '/admin' })
  }, { prefix: '/api' })

  await app.register(async (scope) => {
    await scope.register(adminArticlesRoutes, { prefix: '/admin/articles' })
    await scope.register(adminUploadRoutes, { prefix: '/admin/upload-image' })
  }, { prefix: '/api' })

  try {
    await ensureSearchIndex()
  } catch (err) {
    app.log.warn({ err }, 'Meilisearch unavailable — search falls back to database')
  }

  try {
    await app.listen({ port: config.port, host: '0.0.0.0' })
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}

void main()
