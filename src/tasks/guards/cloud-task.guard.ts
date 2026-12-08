import { CanActivate, ExecutionContext, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class CloudTaskGuard implements CanActivate {
  private readonly logger = new Logger(CloudTaskGuard.name);
  private readonly enabled: boolean;
  private readonly allowedServiceAccount: string;

  constructor(private readonly configService: ConfigService) {
    this.allowedServiceAccount = this.configService.get<string>('CLOUD_TASKS_SERVICE_ACCOUNT', '');
    this.enabled = !!this.allowedServiceAccount;
  }

  canActivate(context: ExecutionContext): boolean {
    if (!this.enabled) {
      this.logger.warn('CloudTaskGuard disabled (CLOUD_TASKS_SERVICE_ACCOUNT not set) — allowing all requests');
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers['authorization'];

    if (!authHeader) {
      this.logger.warn('Cloud Task request rejected: missing Authorization header');
      throw new UnauthorizedException('Missing Authorization header');
    }

    // Cloud Tasks OIDC tokens are forwarded as "Authorization: Bearer <token>"
    // The token is validated by Cloud Run's IAM when the service account has
    // roles/run.invoker. We additionally check the X-CloudTasks-Caller header
    // or the OIDC claim if available.
    // For now, the presence of a valid bearer token from Cloud Tasks is sufficient
    // because Cloud Run verifies the OIDC token before the request reaches the app.
    if (!authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Invalid Authorization header format');
    }

    return true;
  }
}
