import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';

@Processor('sms')
export class SmsProcessor extends WorkerHost {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async process(job: Job<{ orderId: string }>) {
    const order = await this.prisma.order.findUnique({ where: { id: job.data.orderId } });
    if (!order) {
      return { skipped: true };
    }

    await this.prisma.notification.create({
      data: {
        recipientType: 'customer',
        recipientId: order.customerId,
        channel: 'sms',
        templateKey: job.name,
        body: `Your order ${order.orderNo} has been received.`,
        payload: { orderId: order.id },
        status: 'pending',
      },
    });

    return { queued: true };
  }
}
