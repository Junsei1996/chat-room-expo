/**
 * Turns off two-factor sign-in for an admin who lost their authenticator and recovery codes
 * (or after rotating the key that encrypts the secrets). They set it up again on next sign-in.
 *   npm run reset-2fa -w @chatflow/api -- admin@example.com
 */
require("dotenv").config();
const { PrismaClient } = require("@prisma/client");

async function main() {
  const [email] = process.argv.slice(2);
  if (!email) {
    console.error("Usage: npm run reset-2fa -w @chatflow/api -- <email>");
    process.exit(1);
  }
  const prisma = new PrismaClient();
  try {
    const user = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } } });
    if (!user) {
      console.error(`No account with email ${email}.`);
      process.exit(1);
    }
    await prisma.user.update({
      where: { id: user.id },
      data: { twoFactorSecret: null, twoFactorEnabledAt: null, twoFactorRecoveryHashes: [], twoFactorLastStep: null },
    });
    console.log(`Two-factor sign-in reset for ${user.name} <${user.email}>.`);
  } finally {
    await prisma.$disconnect();
  }
}

main();
