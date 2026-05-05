import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TrackEventDto } from './dto/track-event.dto';

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async track(dto: TrackEventDto) {
    await this.prisma.analyticsEvent.create({
      data: {
        sessionId: dto.sessionId,
        customerId: dto.customerId,
        eventName: dto.eventName,
        entityType: dto.entityType,
        entityId: dto.entityId,
        url: dto.url,
        metadata: (dto.metadata ?? {}) as any,
      },
    });

    return { tracked: true };
  }

  async summary() {
    const [orders, revenue, customers] = await Promise.all([
      this.prisma.order.count(),
      this.prisma.order.aggregate({ _sum: { grandTotal: true } }),
      this.prisma.customer.count(),
    ]);

    return {
      orders,
      revenue: revenue._sum.grandTotal ?? 0,
      customers,
    };
  }
}
