import { PrismaClient } from '@prisma/client';

const testPrisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/team_chat_test',
    },
  },
});

export async function resetDb() {
  await testPrisma.message.deleteMany();
  await testPrisma.channel.deleteMany();
  await testPrisma.teamMember.deleteMany();
  await testPrisma.team.deleteMany();
  await testPrisma.refreshToken.deleteMany();
  await testPrisma.user.deleteMany();
}

export { testPrisma };
