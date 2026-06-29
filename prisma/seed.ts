import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { AccountType, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

async function main() {
  const ownerId = 'demo-user';
  const currency = 'NGN';

  const clearing = await prisma.account.upsert({
    where: { code: 'SYSTEM:CLEARING' },
    update: {},
    create: {
      code: 'SYSTEM:CLEARING',
      name: 'System Clearing',
      type: AccountType.ASSET,
      currency,
    },
  });

  let wallet = await prisma.wallet.findFirst({
    where: { ownerId },
    include: { account: true },
  });

  if (!wallet) {
    wallet = await prisma.wallet.create({
      data: { ownerId, currency },
      include: { account: true },
    });

    const account = await prisma.account.create({
      data: {
        walletId: wallet.id,
        code: `WALLET:${wallet.id}`,
        name: `Wallet ${wallet.id}`,
        type: AccountType.LIABILITY,
        currency,
      },
    });

    wallet = { ...wallet, account };
  }

  if (!wallet.account) {
    throw new Error('Seed wallet is missing its liability account');
  }

  const existingEntry = await prisma.journalEntry.findFirst({
    where: { walletId: wallet.id, reference: 'seed-opening-credit' },
  });

  if (!existingEntry) {
    await prisma.journalEntry.create({
      data: {
        walletId: wallet.id,
        reference: 'seed-opening-credit',
        description: 'Seed demo credit',
        lines: {
          create: [
            {
              accountId: clearing.id,
              debit: '2500.0000',
              credit: '0.0000',
            },
            {
              accountId: wallet.account.id,
              debit: '0.0000',
              credit: '2500.0000',
            },
          ],
        },
      },
    });
  }

  console.log(`Seeded wallet ${wallet.id} for ${ownerId} with sample journal entry`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
