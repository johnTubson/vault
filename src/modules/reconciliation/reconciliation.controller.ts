import { Controller, Get, Post, UseGuards } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiSecurity,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ApiKeyGuard } from '../../common/auth/api-key.guard';
import { ReconciliationRunResponseDto } from './dto/reconciliation.dto';
import { ReconciliationService } from './reconciliation.service';

@ApiTags('reconciliation')
@ApiSecurity('api-key')
@ApiUnauthorizedResponse({ description: 'Missing or invalid API key' })
@UseGuards(ApiKeyGuard)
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
