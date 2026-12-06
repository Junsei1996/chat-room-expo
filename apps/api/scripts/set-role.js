/**
 * Gives or removes the admin role.
 *   npm run set-role -w @chatflow/api -- you@example.com ADMIN
 *   npm run set-role -w @chatflow/api -- you@example.com USER
 */
require("dotenv").config();
const { PrismaClient } = require("@prisma/client");

async function main() {
  const [email, role = "ADMIN"] = process.argv.slice(2);
  if (!email || !["ADMIN", "USER"].includes(role)) {
    console.error("Usage: npm run set-role -w @chatflow/api -- <email> [ADMIN|USER]");
    process.exit(1);
  }
  const prisma = new PrismaClient();
  try {
    const user = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } } });
    if (!user) {
      console.error(`No account with email ${email}.`);
      process.exit(1);
    }
    await prisma.user.update({ where: { id: user.id }, data: { role } });
    console.log(`${user.name} <${user.email}> is now ${role}.`);
  } finally {
    await prisma.$disconnect();
  }
}

main();
