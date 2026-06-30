import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { HealthResponseDto } from './common/dto/health.dto';

@ApiTags('health')
@Controller('health')
export class HealthController {
  @Get()
  @ApiOkResponse({ type: HealthResponseDto })
  check(): HealthResponseDto {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      modules: {
        ledger: 'ok',
        wallet: 'ok',
        webhook: 'ok',
        payout: 'ok',
        reconciliation: 'ok',
        risk: 'ok',
      },
    };
  }
}
