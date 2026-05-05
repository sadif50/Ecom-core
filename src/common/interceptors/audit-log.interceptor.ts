import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import { Prisma } from '../../generated/prisma';
import { PrismaService } from '../../modules/prisma/prisma.service';

@Injectable()
export class AuditLogInterceptor implements NestInterceptor {
  constructor(private readonly prisma: PrismaService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest();
    const method = request.method;

    // Only log mutating admin actions
    if (!['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) {
      return next.handle();
    }

    const path: string = request.route?.path ?? request.url;
    if (!path.includes('admin')) {
      return next.handle();
    }

    const user = request.user;
    const body = request.body;

    return next.handle().pipe(
      tap(async (responseData) => {
        try {
          const entityType = this.extractEntityType(path);
          const entityId = responseData?.id ?? request.params?.id;

          await this.prisma.auditLog.create({
            data: {
              actorUserId: user?.id,
              action: `${method} ${path}`,
              entityType,
              entityId: entityId ?? null,
              ip: request.ip,
              userAgent: request.headers?.['user-agent'],
              before: Prisma.JsonNull,
              after: body ? (body as any) : null,
            },
          });
        } catch {
          // Non-blocking: audit log failure should not break the request
        }
      }),
    );
  }

  private extractEntityType(path: string): string {
    const segments = path.split('/').filter(Boolean);
    const adminIdx = segments.indexOf('admin');
    if (adminIdx >= 0 && segments[adminIdx + 1]) {
      return segments[adminIdx + 1];
    }
    return 'unknown';
  }
}
