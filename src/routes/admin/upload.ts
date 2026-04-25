import type { FastifyPluginAsync } from 'fastify'
import { randomUUID } from 'crypto'
import { extensionForMime, uploadImageToR2 } from '../../services/r2.js'

const MAX_BYTES = 5 * 1024 * 1024
const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp'])

const adminUploadRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.addHook('preHandler', fastify.verifyAdmin)

  fastify.post('/', async (request, reply) => {
    const file = await request.file({
      limits: { fileSize: MAX_BYTES },
    })

    if (!file) {
      return reply.status(400).send({ error: 'Missing file field' })
    }

    if (file.fieldname !== 'file') {
      return reply.status(400).send({ error: 'Expected field name "file"' })
    }

    const mime = file.mimetype || ''
    if (!ALLOWED.has(mime)) {
      return reply.status(400).send({ error: 'Only jpg, png, or webp images are allowed' })
    }

    if (!extensionForMime(mime)) {
      return reply.status(400).send({ error: 'Unsupported image type' })
    }

    const buffer = await file.toBuffer()
    if (buffer.length > MAX_BYTES) {
      return reply.status(400).send({ error: 'File too large (max 5MB)' })
    }

    try {
      const url = await uploadImageToR2(buffer, mime, randomUUID())
      return { url }
    } catch (err) {
      fastify.log.error({ err }, 'R2 upload failed')
      return reply.status(500).send({ error: 'Upload failed' })
    }
  })
}

export default adminUploadRoutes
