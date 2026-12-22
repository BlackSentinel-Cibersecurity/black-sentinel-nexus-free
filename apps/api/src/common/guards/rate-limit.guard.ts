import {
  Injectable,
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
} from '@nestjs/common';

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

@Injectable()
export class RateLimitGuard implements CanActivate {
  private store = new Map<string, RateLimitEntry>();
  private readonly maxAttempts = 10;
  private readonly windowMs = 900000;

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const ip = request.ip || request.connection?.remoteAddress || 'unknown';
    const key = `login:${ip}`;
    const now = Date.now();
    const entry = this.store.get(key);

    if (entry && now < entry.resetAt) {
      if (entry.count >= this.maxAttempts) {
        const retryAfter = Math.ceil((entry.resetAt - now) / 1000);
        throw new HttpException(
          {
            message: `Too many login attempts. Retry after ${retryAfter} seconds`,
            retryAfter,
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      entry.count++;
    } else {
      this.store.set(key, { count: 1, resetAt: now + this.windowMs });
    }

    return true;
  }
}
