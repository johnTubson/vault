import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiSecurity,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ApiKeyGuard } from '../../common/auth/api-key.guard';
import { AuditService } from './audit.service';
import { AuditListResponseDto, AuditQueryDto } from './dto/audit.dto';

@ApiTags('audit')
@ApiSecurity('api-key')
@ApiUnauthorizedResponse({ description: 'Missing or invalid API key' })
@UseGuards(ApiKeyGuard)
@Controller('audit')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @ApiOperation({ summary: 'Paginated audit log of webhook and ledger events' })
  @ApiOkResponse({ type: AuditListResponseDto })
  list(@Query() query: AuditQueryDto) {
    return this.auditService.listEvents(query);
  }
}
