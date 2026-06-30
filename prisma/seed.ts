import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { AccountType, PrismaClient, RiskAction, RiskRuleType } from '@prisma/client';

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

  await prisma.riskRule.upsert({
    where: { name: 'max_single_credit' },
    update: {
      config: { maxAmount: '50000.0000' },
      action: RiskAction.BLOCK,
      enabled: true,
    },
    create: {
      name: 'max_single_credit',
      type: RiskRuleType.MAX_AMOUNT,
      config: { maxAmount: '50000.0000' },
      action: RiskAction.BLOCK,
      enabled: true,
    },
  });

  await prisma.riskRule.upsert({
    where: { name: 'velocity_per_hour' },
    update: {
      config: { maxCount: 10, windowHours: 1 },
      action: RiskAction.FLAG,
      enabled: true,
    },
    create: {
      name: 'velocity_per_hour',
      type: RiskRuleType.VELOCITY_PER_HOUR,
      config: { maxCount: 10, windowHours: 1 },
      action: RiskAction.FLAG,
      enabled: true,
    },
  });

  await prisma.providerSettlement.upsert({
    where: { providerRef: 'seed-orphan-paystack-ref' },
    update: {
      journalRef: 'webhook:paystack:seed-orphan',
      amount: '1500.0000',
      source: 'seed_mismatch',
    },
    create: {
      provider: 'paystack',
      providerRef: 'seed-orphan-paystack-ref',
      journalRef: 'webhook:paystack:seed-orphan',
      amount: '1500.0000',
      currency,
      source: 'seed_mismatch',
    },
  });

  console.log(`Seeded wallet ${wallet.id} for ${ownerId} with sample journal entry`);
  console.log('Seeded risk rules: max_single_credit (BLOCK), velocity_per_hour (FLAG)');
  console.log('Seeded orphan provider settlement for reconciliation demo');
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
