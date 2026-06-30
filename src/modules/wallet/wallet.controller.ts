import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CreateWalletDto, CreditWalletDto, HoldFundsDto } from './dto/wallet.dto';
import {
  CreditResponseDto,
  HoldResponseDto,
  WalletBalanceDto,
  WalletResponseDto,
} from './dto/wallet-response.dto';
import { WalletService } from './wallet.service';

@ApiTags('wallets')
@Controller()
export class WalletController {
  constructor(private readonly walletService: WalletService) {}

  @Post('wallets')
  @ApiOperation({ summary: 'Create a wallet' })
  @ApiCreatedResponse({ type: WalletResponseDto })
  createWallet(@Body() dto: CreateWalletDto) {
    return this.walletService.createWallet(dto.ownerId, dto.currency);
  }

  @Post('wallets/:id/credit')
  @ApiOperation({ summary: 'Credit a wallet via double-entry journal post' })
  @ApiCreatedResponse({ type: CreditResponseDto })
  creditWallet(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CreditWalletDto) {
    return this.walletService.creditWallet(id, dto.amount, dto.reference);
  }

  @Get('wallets/:id/balance')
  @ApiOperation({ summary: 'Get wallet ledger, available, and pending balances' })
  @ApiOkResponse({ type: WalletBalanceDto })
  getBalance(@Param('id', ParseUUIDPipe) id: string) {
    return this.walletService.getBalance(id);
  }

  @Post('wallets/:id/hold')
  @ApiOperation({ summary: 'Place a hold on available wallet funds' })
  @ApiCreatedResponse({ type: HoldResponseDto })
  createHold(@Param('id', ParseUUIDPipe) id: string, @Body() dto: HoldFundsDto) {
    return this.walletService.createHold(id, dto.amount, dto.reference);
  }

  @Post('holds/:id/release')
  @ApiOperation({ summary: 'Release an active hold' })
  @ApiOkResponse({ type: HoldResponseDto })
  releaseHold(@Param('id', ParseUUIDPipe) id: string) {
    return this.walletService.releaseHold(id);
  }
}
