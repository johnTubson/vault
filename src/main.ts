import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  // rawBody: webhook HMAC must be computed over the exact bytes received.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  const config = new DocumentBuilder()
    .setTitle('Vault API')
    .setDescription(
      'Fintech wallet ledger — double-entry accounting, idempotent webhooks, payout batches, reconciliation, and risk rules.',
    )
    .setVersion('1.1.0')
    .addApiKey({ type: 'apiKey', name: 'x-api-key', in: 'header' }, 'api-key')
    .addTag('health', 'Service health and readiness')
    .addTag('wallets', 'Wallet CRUD, credits, holds, and balances')
    .addTag('webhooks', 'Paystack mock webhook ingest')
    .addTag('payouts', 'Payout batch lifecycle')
    .addTag('reconciliation', 'Provider vs ledger matching')
    .addTag('audit', 'Paginated audit event log')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, document);

  const port = process.env.PORT ?? 3000;
  await app.listen(port);
  console.log(`Vault API running on http://localhost:${port}`);
  console.log(`Swagger UI at http://localhost:${port}/docs`);
}

bootstrap();
