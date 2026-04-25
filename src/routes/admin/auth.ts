import type { FastifyPluginAsync } from 'fastify'
import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import { z } from 'zod'
import { config } from '../../config.js'
import { prisma } from '../../lib/prisma.js'

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
})

const adminAuthRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.post('/login', async (request, reply) => {
    const parsed = loginSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid request body' })
    }
    const { email, password } = parsed.data

    const user = await prisma.adminUser.findUnique({ where: { email } })
    if (!user) {
      return reply.status(401).send({ error: 'Invalid email or password' })
    }

    const ok = await bcrypt.compare(password, user.password)
    if (!ok) {
      return reply.status(401).send({ error: 'Invalid email or password' })
    }

    const token = jwt.sign(
      { sub: String(user.id), email: user.email },
      config.jwtSecret,
      { expiresIn: '7d' },
    )

    return { token }
  })
}

export default adminAuthRoutes
