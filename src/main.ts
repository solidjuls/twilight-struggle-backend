import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as cookieParser from 'cookie-parser';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ThrottlerExceptionFilter } from './common/filters/throttler-exception.filter';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';

// APP_SECRETS — GCP Secret Manager free tier allows only 6 secret versions total.
// We have 2 environments (test + prod) × 3 secrets each = 6, so three sensitive values
// (SMTP_PWD_JUNTA, SHRKBOT_API_KEY, TOKEN_RESET_PASSWORD_ENCRYPTION_SECRET) are packed
// into a single JSON secret and unpacked here at startup before any service reads them.
// To add a new secret: add it to the APP_SECRETS JSON in GCP and to this block.
if (process.env.APP_SECRETS) {
  const s = JSON.parse(process.env.APP_SECRETS);
  if (s.SMTP_PWD_JUNTA) process.env.SMTP_PWD_JUNTA = s.SMTP_PWD_JUNTA;
  if (s.SHRKBOT_API_KEY) process.env.SHRKBOT_API_KEY = s.SHRKBOT_API_KEY;
  if (s.TOKEN_RESET_PASSWORD_ENCRYPTION_SECRET)
    process.env.TOKEN_RESET_PASSWORD_ENCRYPTION_SECRET = s.TOKEN_RESET_PASSWORD_ENCRYPTION_SECRET;
}

async function bootstrap() {
  console.log('DATABASE_URL is set:', !!process.env.DATABASE_URL);
  console.log('DATABASE_URL length:', process.env.DATABASE_URL?.length);
  console.log('DATABASE_URL starts with:', process.env.DATABASE_URL?.substring(0, 30));

  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.useGlobalFilters(new ThrottlerExceptionFilter(), new AllExceptionsFilter());

  // Configure body parser to handle large payloads (for CSV uploads)
  // Increase limits to support large CSV files
  app.useBodyParser('json', {
    limit: '50mb',
    parameterLimit: 100000 // Increase parameter limit for large CSV data
  });
  app.useBodyParser('urlencoded', {
    limit: '50mb',
    extended: true,
    parameterLimit: 100000
  });

  // Enable cookie parser for JWT authentication
  app.use(cookieParser());

  console.log('DATABASE_URL set:', !!process.env.DATABASE_URL, process.env.DATABASE_URL);

  // Get allowed origins from environment variable or use defaults
  const allowedOrigins = process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS.split(',').map(origin => origin.trim())
    : ['http://localhost:3000', 'http://localhost:3001'];

  // Always allow production domain (apex + www)
  allowedOrigins.push('https://twilight-struggle.com', 'https://www.twilight-struggle.com');

  const vercelDomainRegex = /^https?:\/\/(?:[a-zA-Z0-9-]+\.)*vercel\.app$/i;
  const cloudRunDomainRegex = /^https?:\/\/(?:[a-zA-Z0-9-]+\.)*run\.app$/i;
  const firebaseDomainRegex = /^https?:\/\/(?:[a-zA-Z0-9-]+\.)*(web\.app|firebaseapp\.com)$/i;
  const netlifyDomainRegex = /^https?:\/\/(?:[a-zA-Z0-9-]+\.)*netlify\.app$/i;


  // Enable CORS for frontend communication
  app.enableCors({
    // The origin function checks the incoming origin against our allowed list and regex.
    origin: (origin, callback) => {
      // 1. Allow requests with no origin (like mobile apps, server-to-server, or same-origin)
      if (!origin) {
        return callback(null, true);
      }

      // 2. Check if the origin is in the explicit allowed list
      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      // 3. Check if the origin matches known hosting patterns
      if (vercelDomainRegex.test(origin) || cloudRunDomainRegex.test(origin) || firebaseDomainRegex.test(origin) || netlifyDomainRegex.test(origin)) {
        return callback(null, true);
      }

      // 4. If none of the above passed, the request is rejected.
      console.error(`CORS Failure: Origin "${origin}" rejected. Does not match static list or regex pattern.`);
      
      // Reject the origin
      const error = new Error(`Not allowed by CORS: ${origin}`);
      return callback(error, false);
    },
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
    maxAge: 86400,
  });

  // Global prefix for all routes
  app.setGlobalPrefix('api');

  // Swagger UI (dev only, or when explicitly enabled)
  if (process.env.ENABLE_SWAGGER === 'true' || process.env.NODE_ENV !== 'production') {
    const config = new DocumentBuilder()
      .setTitle('Twilight Struggle API')
      .setDescription('API contract for the Twilight Struggle backend')
      .setVersion('1.0')
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api/docs', app, document);
  }

  const port = process.env.PORT || 4002;
  await app.listen(port);

  console.log(`🚀 NestJS Backend is running on: http://localhost:${port}/api`);
}

bootstrap();
