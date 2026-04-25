import 'dotenv/config'
import bcrypt from 'bcrypt'
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

const DEFAULT_CATEGORIES: { name: string; slug: string }[] = [
  { name: 'Điện thoại', slug: 'dien-thoai' },
  { name: 'Laptop & máy tính', slug: 'laptop-may-tinh' },
  { name: 'Âm thanh', slug: 'am-thanh' },
  { name: 'Đồng hồ thông minh', slug: 'dong-ho-thong-minh' },
  { name: 'Camera & quay phim', slug: 'camera-quay-phim' },
  { name: 'Gia dụng', slug: 'gia-dung' },
  { name: 'Phần mềm & dịch vụ', slug: 'phan-mem-dich-vu' },
]

async function main() {
  const email = process.env.SEED_ADMIN_EMAIL ?? 'admin@example.com'
  const password = process.env.SEED_ADMIN_PASSWORD ?? 'changeme'
  const hash = await bcrypt.hash(password, 10)

  await prisma.adminUser.upsert({
    where: { email },
    create: { email, password: hash },
    update: { password: hash },
  })

  console.info(`Seeded admin: ${email} (set SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD to override)`)

  for (const c of DEFAULT_CATEGORIES) {
    await prisma.category.upsert({
      where: { slug: c.slug },
      create: { name: c.name, slug: c.slug },
      update: { name: c.name },
    })
  }

  console.info(`Seeded ${DEFAULT_CATEGORIES.length} categories (upsert by slug)`)
}

void main()
  .then(() => prisma.$disconnect())
  .catch((e) => {
    console.error(e)
    void prisma.$disconnect()
    process.exit(1)
  })
