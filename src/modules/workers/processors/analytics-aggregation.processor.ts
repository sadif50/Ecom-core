import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';

@Processor('analytics-aggregation')
export class AnalyticsAggregationProcessor extends WorkerHost {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async process(job: Job) {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfDay = new Date(startOfDay.getTime() + 24 * 60 * 60 * 1000);

    const [orderCount, revenue, newCustomers, abandonedCarts] = await Promise.all([
      this.prisma.order.count({
        where: { createdAt: { gte: startOfDay, lt: endOfDay } },
      }),
      this.prisma.order.aggregate({
        where: {
          createdAt: { gte: startOfDay, lt: endOfDay },
          paymentStatus: { in: ['paid', 'cod_pending'] },
        },
        _sum: { grandTotal: true },
      }),
      this.prisma.customer.count({
        where: { createdAt: { gte: startOfDay, lt: endOfDay } },
      }),
      this.prisma.cart.count({
        where: {
          status: 'abandoned',
          updatedAt: { gte: startOfDay, lt: endOfDay },
        },
      }),
    ]);

    // Store aggregated data as an analytics event
    await this.prisma.analyticsEvent.create({
      data: {
        eventName: 'daily_aggregation',
        entityType: 'system',
        metadata: {
          date: startOfDay.toISOString().split('T')[0],
          orderCount,
          revenue: revenue._sum.grandTotal?.toString() ?? '0',
          newCustomers,
          abandonedCarts,
        } as any,
      },
    });

    return {
      date: startOfDay.toISOString().split('T')[0],
      orderCount,
      revenue: revenue._sum.grandTotal ?? 0,
      newCustomers,
      abandonedCarts,
    };
  }
}
