import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';

@Processor('abandoned-cart')
export class AbandonedCartProcessor extends WorkerHost {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async process(job: Job<{ cartId: string }>) {
    const cart = await this.prisma.cart.findUnique({ where: { id: job.data.cartId } });
    if (!cart || cart.status !== 'active') {
      return { skipped: true };
    }

    await this.prisma.abandonedCartTracking.upsert({
      where: { cartId: cart.id },
      create: {
        cartId: cart.id,
        customerId: cart.customerId,
        status: 'reminder_due',
        lastActivityAt: cart.updatedAt,
        nextReminderAt: new Date(Date.now() + 6 * 60 * 60 * 1000),
      },
      update: {
        status: 'reminder_due',
        reminderCount: { increment: 1 },
        nextReminderAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });

    return { tracked: true };
  }
}
