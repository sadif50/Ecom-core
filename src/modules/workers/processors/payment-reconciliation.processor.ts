import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';

@Processor('payment-reconciliation')
export class PaymentReconciliationProcessor extends WorkerHost {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async process(job: Job<{ provider: string; payload: any }>) {
    const transactionId =
      job.data.payload?.transaction_id ?? job.data.payload?.tran_id ?? job.data.payload?.paymentID;

    if (!transactionId) {
      return { skipped: true, reason: 'missing transaction id' };
    }

    const payment = await this.prisma.payment.findFirst({
      where: {
        provider: job.data.provider as any,
        transactionId,
      },
    });

    if (!payment) {
      return { skipped: true, reason: 'payment not found' };
    }

    await this.prisma.$transaction([
      this.prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: 'paid',
          gatewayPayload: job.data.payload,
          paidAt: new Date(),
        },
      }),
      this.prisma.order.update({
        where: { id: payment.orderId },
        data: {
          status: 'confirmed',
          paymentStatus: 'paid',
        },
      }),
    ]);

    return { reconciled: true };
  }
}
