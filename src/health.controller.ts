import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';

@ApiTags('health')
@Controller('health')
export class HealthController {
  @Get()
  @ApiOkResponse({ description: 'Health check' })
  check() {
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
