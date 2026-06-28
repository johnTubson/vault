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
        ledger: 'pending',
        wallet: 'pending',
        webhook: 'pending',
        payout: 'pending',
        reconciliation: 'pending',
        risk: 'pending',
      },
    };
  }
}
