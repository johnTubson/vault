import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { RootResponseDto } from './common/dto/health.dto';

@ApiTags('health')
@Controller()
export class AppController {
  @Get()
  @ApiOkResponse({ type: RootResponseDto })
  root(): RootResponseDto {
    return {
      service: 'vault-api',
      version: '1.0.0',
      docs: '/docs',
      status: 'ok',
    };
  }
}
