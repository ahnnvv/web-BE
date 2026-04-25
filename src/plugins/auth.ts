import fp from 'fastify-plugin'
import jwt from 'jsonwebtoken'
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify'
import { config } from '../config.js'

export type AdminJwtPayload = { sub: string; email: string }

const authPlugin: FastifyPluginAsync = async (fastify) => {
  fastify.decorate(
    'verifyAdmin',
    async function verifyAdmin(request: FastifyRequest, reply: FastifyReply) {
      const header = request.headers.authorization
      if (!header?.startsWith('Bearer ')) {
        return reply.status(401).send({ error: 'Unauthorized' })
      }
      const token = header.slice('Bearer '.length).trim()
      try {
        const payload = jwt.verify(token, config.jwtSecret) as AdminJwtPayload
        request.admin = {
          id: Number(payload.sub),
          email: payload.email,
        }
      } catch {
        return reply.status(401).send({ error: 'Invalid or expired token' })
      }
    },
  )
}

export default fp(authPlugin, { name: 'admin-auth' })

declare module 'fastify' {
  interface FastifyInstance {
    verifyAdmin: (request: FastifyRequest, reply: FastifyReply) => Promise<void>
  }

  interface FastifyRequest {
    admin?: { id: number; email: string }
  }
}
