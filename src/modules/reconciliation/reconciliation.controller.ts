import { Controller, Get, Post } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ReconciliationRunResponseDto } from './dto/reconciliation.dto';
import { ReconciliationService } from './reconciliation.service';

@ApiTags('reconciliation')
@Controller('reconciliation')
export class ReconciliationController {
  constructor(private readonly reconciliationService: ReconciliationService) {}

  @Post('run')
  @ApiOperation({ summary: 'Run reconciliation manually' })
  @ApiOkResponse({ type: ReconciliationRunResponseDto })
  run() {
    return this.reconciliationService.run();
  }

  @Get('reports/latest')
  @ApiOperation({ summary: 'Get the latest reconciliation report' })
  @ApiOkResponse({ type: ReconciliationRunResponseDto })
  latestReport() {
    return this.reconciliationService.getLatestReport();
  }
}
