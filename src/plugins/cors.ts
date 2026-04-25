import cors from '@fastify/cors'
import type { FastifyPluginAsync } from 'fastify'
import { getCorsOrigin } from '../config.js'

const corsPlugin: FastifyPluginAsync = async (fastify) => {
  await fastify.register(cors, {
    origin: getCorsOrigin(),
    credentials: true,
  })
}

export default corsPlugin
