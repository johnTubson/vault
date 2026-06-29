import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AccountType, HoldStatus, Prisma } from '@prisma/client';
import { getOrCreateClearingAccount } from '../../common/accounts';
import { formatMoney, toMoney, ZERO } from '../../common/money';
import { LedgerService } from '../ledger/ledger.service';
import { PrismaService } from '../../prisma/prisma.service';

export interface WalletBalance {
  walletId: string;
  currency: string;
  ledgerBalance: string;
  available: string;
  pending: string;
}

@Injectable()
export class WalletService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledgerService: LedgerService,
  ) {}

  async createWallet(ownerId: string, currency = 'NGN') {
    return this.prisma.$transaction(async (tx) => {
      const wallet = await tx.wallet.create({
        data: { ownerId, currency },
      });

      await tx.account.create({
        data: {
          walletId: wallet.id,
          code: `WALLET:${wallet.id}`,
          name: `Wallet ${wallet.id}`,
          type: AccountType.LIABILITY,
          currency,
        },
      });

      return wallet;
    });
  }

  async creditWallet(walletId: string, amountInput: string, reference: string) {
    const amount = toMoney(amountInput);
    const { wallet, account } = await this.findWalletWithAccount(walletId);
    const clearingAccount = await getOrCreateClearingAccount(this.prisma, wallet.currency);

    const entry = await this.ledgerService.post({
      walletId,
      reference,
      description: `Credit wallet ${walletId}`,
      lines: [
        { accountId: clearingAccount.id, debit: amount },
        { accountId: account.id, credit: amount },
      ],
    });

    return {
      walletId,
      reference,
      amount: formatMoney(amount),
      journalEntryId: entry.id,
    };
  }

  async getBalance(walletId: string): Promise<WalletBalance> {
    const { wallet, account } = await this.findWalletWithAccount(walletId);
    const available = await this.getAvailableBalance(walletId, account.id);

    const ledgerBalance = await this.ledgerService.getAccountBalance(account.id);
    const pending = await this.getActiveHoldTotal(walletId);

    return {
      walletId,
      currency: wallet.currency,
      ledgerBalance: formatMoney(ledgerBalance),
      available: formatMoney(available),
      pending: formatMoney(pending),
    };
  }

  async getAvailableBalance(
    walletId: string,
    accountId?: string,
    tx?: Prisma.TransactionClient,
  ): Promise<Prisma.Decimal> {
    const client = tx ?? this.prisma;
    const resolvedAccountId =
      accountId ?? (await this.findWalletWithAccount(walletId, client)).account.id;

    const ledgerBalance = await this.ledgerService.getAccountBalance(resolvedAccountId, tx);
    const pending = await this.getActiveHoldTotal(walletId, tx);

    return ledgerBalance.minus(pending);
  }

  async createHold(
    walletId: string,
    amountInput: string,
    reference?: string,
    tx?: Prisma.TransactionClient,
  ) {
    const amount = toMoney(amountInput);
    const client = tx ?? this.prisma;
    const { wallet, account } = await this.findWalletWithAccount(walletId, client);
    const available = await this.getAvailableBalance(wallet.id, account.id, tx);

    if (available.lt(amount)) {
      throw new BadRequestException(
        `Insufficient available balance: available=${formatMoney(available)} requested=${formatMoney(amount)}`,
      );
    }

    const hold = await client.hold.create({
      data: {
        walletId: wallet.id,
        amount,
        reference,
        status: HoldStatus.ACTIVE,
      },
    });

    return {
      holdId: hold.id,
      walletId,
      amount: formatMoney(amount),
      reference: hold.reference,
      status: hold.status,
    };
  }

  async releaseHold(holdId: string, tx?: Prisma.TransactionClient) {
    const client = tx ?? this.prisma;
    const hold = await client.hold.findUnique({ where: { id: holdId } });

    if (!hold) {
      throw new NotFoundException(`Hold ${holdId} not found`);
    }

    if (hold.status === HoldStatus.RELEASED) {
      throw new ConflictException(`Hold ${holdId} is already released`);
    }

    const released = await client.hold.update({
      where: { id: holdId },
      data: {
        status: HoldStatus.RELEASED,
        releasedAt: new Date(),
      },
    });

    return {
      holdId: released.id,
      walletId: released.walletId,
      amount: formatMoney(released.amount),
      status: released.status,
      releasedAt: released.releasedAt,
    };
  }

  private async findWalletWithAccount(
    walletId: string,
    client: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    const wallet = await client.wallet.findUnique({
      where: { id: walletId },
      include: { account: true },
    });

    const account = wallet?.account;
    if (!wallet || !account) {
      throw new NotFoundException(`Wallet ${walletId} not found`);
    }

    return { wallet, account };
  }

  private async getActiveHoldTotal(
    walletId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<Prisma.Decimal> {
    const client = tx ?? this.prisma;
    const totals = await client.hold.aggregate({
      where: { walletId, status: HoldStatus.ACTIVE },
      _sum: { amount: true },
    });

    return totals._sum.amount ?? ZERO;
  }
}
