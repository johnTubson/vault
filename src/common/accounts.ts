import { AccountType, Prisma, PrismaClient } from '@prisma/client';

export const CLEARING_ACCOUNT_CODE = 'SYSTEM:CLEARING';

type DbClient = Prisma.TransactionClient | PrismaClient;

export async function getOrCreateClearingAccount(client: DbClient, currency: string) {
  const existing = await client.account.findUnique({
    where: { code: CLEARING_ACCOUNT_CODE },
  });

  if (existing) {
    return existing;
  }

  return client.account.create({
    data: {
      code: CLEARING_ACCOUNT_CODE,
      name: 'System Clearing',
      type: AccountType.ASSET,
      currency,
    },
  });
}
