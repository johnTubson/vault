import { Controller, Get, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ReconciliationService } from './reconciliation.service';

@ApiTags('reconciliation')
@Controller('reconciliation')
export class ReconciliationController {
  constructor(private readonly reconciliationService: ReconciliationService) {}

  @Post('run')
  @ApiOperation({ summary: 'Run reconciliation manually' })
  run() {
    return this.reconciliationService.run();
  }

  @Get('reports/latest')
  @ApiOperation({ summary: 'Get the latest reconciliation report' })
  latestReport() {
    return this.reconciliationService.getLatestReport();
  }
}
