import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';

@ApiTags('health')
@Controller()
export class AppController {
  @Get()
  @ApiOkResponse({ description: 'Service info' })
  root() {
    return {
      service: 'vault-api',
      version: '0.1.0',
      docs: '/docs',
      status: 'ok',
    };
  }
}
