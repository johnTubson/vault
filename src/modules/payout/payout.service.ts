import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { HoldStatus, PayoutBatchStatus, PayoutItemStatus, Prisma } from '@prisma/client';
import { getOrCreateClearingAccount } from '../../common/accounts';
import { formatMoney, toMoney, ZERO } from '../../common/money';
import { LedgerService } from '../ledger/ledger.service';
import { ReconciliationService } from '../reconciliation/reconciliation.service';
import { WalletService } from '../wallet/wallet.service';
import { PrismaService } from '../../prisma/prisma.service';
import { PayoutItemDto } from './dto/payout.dto';

@Injectable()
export class PayoutService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly walletService: WalletService,
    private readonly ledgerService: LedgerService,
    private readonly reconciliationService: ReconciliationService,
  ) {}

  async createBatch(walletId: string, items: PayoutItemDto[]) {
    const normalizedItems = items.map((item) => ({
      beneficiary: item.beneficiary,
      amount: toMoney(item.amount),
    }));

    const totalAmount = normalizedItems.reduce((sum, item) => sum.add(item.amount), ZERO);

    if (totalAmount.lte(ZERO)) {
      throw new BadRequestException('Payout batch total must be greater than zero');
    }

    return this.prisma.$transaction(async (tx) => {
      await this.walletService.lockWallet(tx, walletId);
      const { wallet, account } = await this.findWalletWithAccount(walletId, tx);
      const available = await this.walletService.getAvailableBalance(wallet.id, account.id, tx);

      if (available.lt(totalAmount)) {
        throw new BadRequestException(
          `Insufficient available balance: available=${formatMoney(available)} requested=${formatMoney(totalAmount)}`,
        );
      }

      const batch = await tx.payoutBatch.create({
        data: {
          walletId,
          status: PayoutBatchStatus.DRAFT,
          totalAmount,
          items: {
            create: normalizedItems.map((item) => ({
              beneficiary: item.beneficiary,
              amount: item.amount,
              status: PayoutItemStatus.PENDING,
            })),
          },
        },
        include: { items: true },
      });

      const hold = await tx.hold.create({
        data: {
          walletId: wallet.id,
          amount: totalAmount,
          reference: `payout-batch:${batch.id}`,
          status: HoldStatus.ACTIVE,
        },
      });

      const updated = await tx.payoutBatch.update({
        where: { id: batch.id },
        data: { holdId: hold.id },
        include: { items: true },
      });

      return this.formatBatch(updated);
    });
  }

  async submitBatch(batchId: string) {
    const batch = await this.prisma.payoutBatch.findUnique({
      where: { id: batchId },
      include: { items: true },
    });

    if (!batch) {
      throw new NotFoundException(`Payout batch ${batchId} not found`);
    }

    if (batch.status !== PayoutBatchStatus.DRAFT) {
      throw new ConflictException(`Payout batch ${batchId} is not in draft status`);
    }

    if (!batch.holdId) {
      throw new BadRequestException(`Payout batch ${batchId} is missing a funds hold`);
    }

    const providerRef = `MOCK-PAY-${batch.id.slice(0, 8).toUpperCase()}`;

    const claimed = await this.prisma.payoutBatch.updateMany({
      where: { id: batchId, status: PayoutBatchStatus.DRAFT },
      data: {
        status: PayoutBatchStatus.SUBMITTED,
        providerRef,
        submittedAt: new Date(),
      },
    });

    if (claimed.count === 0) {
      throw new ConflictException(`Payout batch ${batchId} is not in draft status`);
    }

    try {
      await this.settleBatch(batchId, batch.walletId, batch.holdId, batch.totalAmount, providerRef);
    } catch (error) {
      await this.failBatch(batchId, batch.holdId);
      throw error;
    }

    const settled = await this.prisma.payoutBatch.findUnique({
      where: { id: batchId },
      include: { items: true },
    });

    if (!settled) {
      throw new NotFoundException(`Payout batch ${batchId} not found after submit`);
    }

    return this.formatBatch(settled);
  }

  private async settleBatch(
    batchId: string,
    walletId: string,
    holdId: string,
    totalAmount: Prisma.Decimal,
    providerRef: string,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const wallet = await tx.wallet.findUnique({
        where: { id: walletId },
        include: { account: true },
      });

      if (!wallet?.account) {
        throw new NotFoundException(`Wallet ${walletId} not found`);
      }

      const clearingAccount = await getOrCreateClearingAccount(tx, wallet.currency);
      const reference = `payout-batch:${batchId}`;

      const existingEntry = await tx.journalEntry.findFirst({
        where: { walletId, reference },
      });

      if (!existingEntry) {
        await this.ledgerService.post(
          {
            walletId,
            reference,
            description: `Payout batch ${batchId}`,
            lines: [
              { accountId: wallet.account.id, debit: totalAmount },
              { accountId: clearingAccount.id, credit: totalAmount },
            ],
          },
          tx,
        );
      }

      const holdUpdate = await tx.hold.updateMany({
        where: { id: holdId, status: HoldStatus.ACTIVE },
        data: { status: HoldStatus.RELEASED, releasedAt: new Date() },
      });

      if (holdUpdate.count === 0) {
        throw new BadRequestException(`Hold ${holdId} is not active`);
      }

      await tx.payoutBatch.update({
        where: { id: batchId },
        data: {
          status: PayoutBatchStatus.SETTLED,
          settledAt: new Date(),
          providerRef,
        },
      });

      await tx.payoutItem.updateMany({
        where: { batchId },
        data: { status: PayoutItemStatus.PAID, providerRef },
      });

      await this.reconciliationService.recordPayoutSettlement({
        providerRef,
        journalRef: reference,
        amount: totalAmount,
        currency: wallet.currency,
      });
    });
  }

  private async failBatch(batchId: string, holdId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.hold.updateMany({
        where: { id: holdId, status: HoldStatus.ACTIVE },
        data: { status: HoldStatus.RELEASED, releasedAt: new Date() },
      });

      await tx.payoutBatch.update({
        where: { id: batchId },
        data: { status: PayoutBatchStatus.FAILED },
      });

      await tx.payoutItem.updateMany({
        where: { batchId },
        data: { status: PayoutItemStatus.FAILED },
      });
    });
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

  private formatBatch(batch: {
    id: string;
    walletId: string;
    status: PayoutBatchStatus;
    totalAmount: Prisma.Decimal;
    holdId: string | null;
    providerRef: string | null;
    createdAt: Date;
    submittedAt: Date | null;
    settledAt: Date | null;
    items: Array<{
      id: string;
      beneficiary: string;
      amount: Prisma.Decimal;
      status: PayoutItemStatus;
      providerRef: string | null;
    }>;
  }) {
    return {
      batchId: batch.id,
      walletId: batch.walletId,
      status: batch.status,
      totalAmount: formatMoney(batch.totalAmount),
      holdId: batch.holdId,
      providerRef: batch.providerRef,
      createdAt: batch.createdAt,
      submittedAt: batch.submittedAt,
      settledAt: batch.settledAt,
      items: batch.items.map((item) => ({
        itemId: item.id,
        beneficiary: item.beneficiary,
        amount: formatMoney(item.amount),
        status: item.status,
        providerRef: item.providerRef,
      })),
    };
  }
}
