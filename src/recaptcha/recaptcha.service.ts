import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class RecaptchaService {
  private readonly logger = new Logger(RecaptchaService.name);
  private readonly secretKey: string;

  constructor(private readonly configService: ConfigService) {
    this.secretKey = this.configService.get<string>('RECAPTCHA_SECRET_KEY', '');
  }

  async verify(token: string): Promise<void> {
    if (!this.secretKey) {
      this.logger.warn('RECAPTCHA_SECRET_KEY not configured, skipping verification');
      return;
    }

    if (!token) {
      throw new BadRequestException('reCAPTCHA token is required');
    }

    const response = await fetch('https://www.google.com/recaptcha/api/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `secret=${encodeURIComponent(this.secretKey)}&response=${encodeURIComponent(token)}`,
    });

    const data = await response.json() as { success: boolean; challenge_ts?: string; hostname?: string; 'error-codes'?: string[] };

    if (!data.success) {
      this.logger.warn(`reCAPTCHA verification failed: ${JSON.stringify(data['error-codes'])}`);
      throw new BadRequestException('reCAPTCHA verification failed. Please try again.');
    }
  }
}
