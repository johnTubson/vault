import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { AccountType, HoldStatus, PrismaClient, RiskAction, RiskRuleType } from '@prisma/client';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

const currency = 'NGN';

interface DemoWallet {
  ownerId: string;
  credits: Array<{ reference: string; amount: string; description: string }>;
  hold?: { amount: string; reference: string };
}

const DEMO_WALLETS: DemoWallet[] = [
  {
    ownerId: 'demo-merchant',
    credits: [
      {
        reference: 'seed-opening-credit',
        amount: '25000.0000',
        description: 'Opening merchant balance',
      },
      { reference: 'seed-sale-001', amount: '8500.0000', description: 'Card payment settlement' },
      { reference: 'seed-sale-002', amount: '3200.0000', description: 'Transfer settlement' },
    ],
    hold: { amount: '5000.0000', reference: 'seed-payout-reserve' },
  },
  {
    ownerId: 'demo-vendor',
    credits: [
      {
        reference: 'seed-vendor-opening',
        amount: '12000.0000',
        description: 'Vendor opening balance',
      },
      {
        reference: 'seed-vendor-payout-in',
        amount: '4500.0000',
        description: 'Marketplace payout credit',
      },
    ],
  },
  {
    ownerId: 'demo-escrow',
    credits: [
      {
        reference: 'seed-escrow-deposit',
        amount: '8000.0000',
        description: 'Buyer escrow deposit',
      },
      { reference: 'seed-escrow-topup', amount: '1500.0000', description: 'Escrow top-up' },
    ],
  },
];

async function getOrCreateClearingAccount() {
  return prisma.account.upsert({
    where: { code: 'SYSTEM:CLEARING' },
    update: {},
    create: {
      code: 'SYSTEM:CLEARING',
      name: 'System Clearing',
      type: AccountType.ASSET,
      currency,
    },
  });
}

async function seedWallet(demo: DemoWallet, clearingAccountId: string) {
  let wallet = await prisma.wallet.findFirst({
    where: { ownerId: demo.ownerId },
    include: { account: true },
  });

  if (!wallet) {
    wallet = await prisma.wallet.create({
      data: { ownerId: demo.ownerId, currency },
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
    throw new Error(`Seed wallet ${demo.ownerId} is missing its liability account`);
  }

  for (const credit of demo.credits) {
    const existingEntry = await prisma.journalEntry.findFirst({
      where: { walletId: wallet.id, reference: credit.reference },
    });

    if (!existingEntry) {
      await prisma.journalEntry.create({
        data: {
          walletId: wallet.id,
          reference: credit.reference,
          description: credit.description,
          lines: {
            create: [
              { accountId: clearingAccountId, debit: credit.amount, credit: '0.0000' },
              { accountId: wallet.account.id, debit: '0.0000', credit: credit.amount },
            ],
          },
        },
      });
    }
  }

  if (demo.hold) {
    const existingHold = await prisma.hold.findFirst({
      where: { walletId: wallet.id, reference: demo.hold.reference },
    });

    if (!existingHold) {
      await prisma.hold.create({
        data: {
          walletId: wallet.id,
          amount: demo.hold.amount,
          reference: demo.hold.reference,
          status: HoldStatus.ACTIVE,
        },
      });
    }
  }

  return wallet;
}

async function main() {
  const clearing = await getOrCreateClearingAccount();
  const wallets = [];

  for (const demo of DEMO_WALLETS) {
    const wallet = await seedWallet(demo, clearing.id);
    wallets.push({ ownerId: demo.ownerId, walletId: wallet.id });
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

  console.log('Demo wallets seeded:');
  for (const { ownerId, walletId } of wallets) {
    console.log(`  ${ownerId} → ${walletId}`);
  }
  console.log('Risk rules: max_single_credit (BLOCK), velocity_per_hour (FLAG)');
  console.log('Orphan provider settlement seeded for reconciliation demo');
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
