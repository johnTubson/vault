import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditService } from './audit.service';
import { AuditListResponseDto, AuditQueryDto } from './dto/audit.dto';

@ApiTags('audit')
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
