import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { pinoHttp } from 'pino-http';
import type { Request, Response, NextFunction } from 'express';
import { mkdirSync } from 'node:fs';
import helmet from 'helmet';
import { config, logger, withCorrelationId } from '@gamearr/shared';

async function bootstrap() {
  // In ESM, static imports are hoisted and executed before this module body.
  // Use a dynamic import to ensure reflect-metadata is loaded before AppModule
  // and its decorators are evaluated.
  const { AppModule } = await import('./app.module.js');
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Manual import can submit large item lists (one entry per file in a
  // directory). Raise the JSON body limit beyond the 100kb default.
  app.useBodyParser('json', { limit: '25mb' });

  mkdirSync(config.paths.datRoot, { recursive: true });
  logger.info({ datRoot: config.paths.datRoot }, 'using dat root');

  app.use(helmet());
  app.enableCors({
    origin: process.env.NODE_ENV === 'production'
      ? (process.env.FRONTEND_URL || 'http://localhost:5173')
      : [process.env.FRONTEND_URL, 'http://127.0.0.1:5174', 'http://localhost:5174', 'http://localhost:5173'].filter(Boolean) as string[],
  });

  const authToken = process.env.AUTH_TOKEN;
  if (!authToken && process.env.NODE_ENV === 'production') throw new Error('AUTH_TOKEN is required');
  if (authToken) {
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.method === 'GET' && ['/live', '/health', '/ready'].includes(req.path)) return next();
      const header = req.headers['authorization'];
      if (header === `Bearer ${authToken}`) return next();
      res.status(401).json({ message: 'Unauthorized' });
    });
  }


  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method === 'POST' && /^\/(?:imports\/organize|organize\/library\/[^/]+)\/?$/i.test(req.path)) {
      res.status(503).json({ message: 'In-place organization is disabled. Scan the library in place.' });
      return;
    }
    next();
  });

  // pino-http's type definitions lag behind the latest pino releases, so we
  // cast our shared logger to `any` to satisfy the expected interface.
  app.use(pinoHttp({ logger: logger as any }));

  app.use((req: Request, _res: Response, next: NextFunction) =>
    withCorrelationId(() => next(), (req as any).id),
  );
  await app.listen(3000);
  logger.info('API listening on port 3000');
}

bootstrap().catch((error) => {
  logger.error({ error }, 'API failed to start');
  process.exit(1);
});
