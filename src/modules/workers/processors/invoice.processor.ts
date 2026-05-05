import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';

@Processor('invoice')
export class InvoiceProcessor extends WorkerHost {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async process(job: Job<{ orderId: string }>) {
    const order = await this.prisma.order.findUnique({
      where: { id: job.data.orderId },
      include: { items: true },
    });

    if (!order) {
      return { skipped: true };
    }

    await this.prisma.notification.create({
      data: {
        recipientType: 'admin',
        channel: 'system',
        templateKey: 'invoice.generated',
        subject: `Invoice ready for ${order.orderNo}`,
        body: `Invoice generation placeholder completed for ${order.orderNo}.`,
        payload: { orderId: order.id },
        status: 'sent',
        sentAt: new Date(),
      },
    });

    return { generated: true };
  }
}
