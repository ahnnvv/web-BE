import 'dotenv/config';
import bcrypt from 'bcrypt';
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
    const email = process.env.SEED_ADMIN_EMAIL ?? 'admin@example.com';
    const password = process.env.SEED_ADMIN_PASSWORD ?? 'changeme';
    const hash = await bcrypt.hash(password, 10);
    await prisma.adminUser.upsert({
        where: { email },
        create: { email, password: hash },
        update: { password: hash },
    });
    console.info(`Seeded admin: ${email} (set SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD to override)`);
}
void main()
    .then(() => prisma.$disconnect())
    .catch((e) => {
    console.error(e);
    void prisma.$disconnect();
    process.exit(1);
});
//# sourceMappingURL=seed.js.map