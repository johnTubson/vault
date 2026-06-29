import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AccountType, HoldStatus, Prisma } from '@prisma/client';
import { formatMoney, toDecimal, toMoney, ZERO } from '../../common/money';
import { LedgerService } from '../ledger/ledger.service';
import { PrismaService } from '../../prisma/prisma.service';

const CLEARING_ACCOUNT_CODE = 'SYSTEM:CLEARING';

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
    const clearingAccount = await this.getOrCreateClearingAccount(wallet.currency);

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
    const ledgerBalance = await this.ledgerService.getAccountBalance(account.id);
    const pending = await this.getActiveHoldTotal(walletId);
    const available = ledgerBalance.minus(pending);

    return {
      walletId,
      currency: wallet.currency,
      ledgerBalance: formatMoney(ledgerBalance),
      available: formatMoney(available),
      pending: formatMoney(pending),
    };
  }

  async createHold(walletId: string, amountInput: string, reference?: string) {
    const amount = toMoney(amountInput);
    const { wallet } = await this.findWalletWithAccount(walletId);
    const balance = await this.getBalance(walletId);
    const available = toDecimal(balance.available);

    if (available.lt(amount)) {
      throw new BadRequestException(
        `Insufficient available balance: available=${balance.available} requested=${formatMoney(amount)}`,
      );
    }

    const hold = await this.prisma.hold.create({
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

  async releaseHold(holdId: string) {
    const hold = await this.prisma.hold.findUnique({ where: { id: holdId } });

    if (!hold) {
      throw new NotFoundException(`Hold ${holdId} not found`);
    }

    if (hold.status === HoldStatus.RELEASED) {
      throw new ConflictException(`Hold ${holdId} is already released`);
    }

    const released = await this.prisma.hold.update({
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

  private async findWalletWithAccount(walletId: string) {
    const wallet = await this.prisma.wallet.findUnique({
      where: { id: walletId },
      include: { account: true },
    });

    const account = wallet?.account;
    if (!wallet || !account) {
      throw new NotFoundException(`Wallet ${walletId} not found`);
    }

    return { wallet, account };
  }

  private async getOrCreateClearingAccount(currency: string) {
    const existing = await this.prisma.account.findUnique({
      where: { code: CLEARING_ACCOUNT_CODE },
    });

    if (existing) {
      return existing;
    }

    return this.prisma.account.create({
      data: {
        code: CLEARING_ACCOUNT_CODE,
        name: 'System Clearing',
        type: AccountType.ASSET,
        currency,
      },
    });
  }

  private async getActiveHoldTotal(walletId: string): Promise<Prisma.Decimal> {
    const totals = await this.prisma.hold.aggregate({
      where: { walletId, status: HoldStatus.ACTIVE },
      _sum: { amount: true },
    });

    return totals._sum.amount ?? ZERO;
  }
}
