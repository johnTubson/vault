import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiSecurity,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ApiKeyGuard } from '../../common/auth/api-key.guard';
import { HttpIdempotencyService } from '../../common/idempotency/http-idempotency.service';
import { CreateWalletDto, CreditWalletDto, HoldFundsDto } from './dto/wallet.dto';
import {
  CreditResponseDto,
  HoldResponseDto,
  WalletBalanceDto,
  WalletResponseDto,
} from './dto/wallet-response.dto';
import { WalletService } from './wallet.service';

@ApiTags('wallets')
@ApiSecurity('api-key')
@ApiUnauthorizedResponse({ description: 'Missing or invalid API key' })
@UseGuards(ApiKeyGuard)
@Controller()
export class WalletController {
  constructor(
    private readonly walletService: WalletService,
    private readonly httpIdempotency: HttpIdempotencyService,
  ) {}

  @Post('wallets')
  @ApiOperation({ summary: 'Create a wallet' })
  @ApiCreatedResponse({ type: WalletResponseDto })
  createWallet(@Body() dto: CreateWalletDto) {
    return this.walletService.createWallet(dto.ownerId, dto.currency);
  }

  @Post('wallets/:id/credit')
  @ApiOperation({ summary: 'Credit a wallet via double-entry journal post' })
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @ApiCreatedResponse({ type: CreditResponseDto })
  creditWallet(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreditWalletDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
  ) {
    const key = this.httpIdempotency.requireKey(idempotencyKey);
    return this.httpIdempotency.execute({
      key,
      scope: `POST:/wallets/${id}/credit`,
      body: dto,
      handler: () => this.walletService.creditWallet(id, dto.amount, dto.reference),
    });
  }

  @Get('wallets/:id/balance')
  @ApiOperation({ summary: 'Get wallet ledger, available, and pending balances' })
  @ApiOkResponse({ type: WalletBalanceDto })
  getBalance(@Param('id', ParseUUIDPipe) id: string) {
    return this.walletService.getBalance(id);
  }

  @Post('wallets/:id/hold')
  @ApiOperation({ summary: 'Place a hold on available wallet funds' })
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @ApiCreatedResponse({ type: HoldResponseDto })
  createHold(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: HoldFundsDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
  ) {
    const key = this.httpIdempotency.requireKey(idempotencyKey);
    return this.httpIdempotency.execute({
      key,
      scope: `POST:/wallets/${id}/hold`,
      body: dto,
      handler: () => this.walletService.createHold(id, dto.amount, dto.reference),
    });
  }

  @Post('holds/:id/release')
  @ApiOperation({ summary: 'Release an active hold' })
  @ApiOkResponse({ type: HoldResponseDto })
  releaseHold(@Param('id', ParseUUIDPipe) id: string) {
    return this.walletService.releaseHold(id);
  }
}
