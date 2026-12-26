import 'reflect-metadata';
import { existsSync } from 'fs';
import { join } from 'path';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { cors: true });

  // Serves the statically exported Next.js app from the same origin, so one process runs everything.
  const webDir = join(__dirname, '..', '..', 'web', 'out');
  if (existsSync(webDir)) {
    app.useStaticAssets(webDir);
    const http = app.getHttpAdapter().getInstance();
    http.use((req: { method: string; path: string }, res: { status: (n: number) => { sendFile: (p: string) => void } }, next: () => void) => {
      if (req.method === 'GET' && !req.path.startsWith('/api') && !req.path.startsWith('/socket.io')) {
        const notFound = join(webDir, '404.html');
        return existsSync(notFound) ? res.status(404).sendFile(notFound) : next();
      }
      next();
    });
  }

  const port = Number(process.env.PORT ?? 4000);
  await app.listen(port, '0.0.0.0');
  console.log(`Kop online działa: http://localhost:${port}`);
}

void bootstrap();
