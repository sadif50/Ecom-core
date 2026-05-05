import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { InitiatePaymentDto } from './dto/initiate-payment.dto';

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue('payment-reconciliation') private readonly reconciliationQueue: Queue,
  ) {}

  async initiate(dto: InitiatePaymentDto) {
    const order = await this.prisma.order.findUnique({
      where: { id: dto.orderId },
      include: { payments: true },
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (order.paymentStatus === 'paid') {
      throw new BadRequestException('Order is already paid');
    }

    const payment = await this.prisma.payment.create({
      data: {
        orderId: order.id,
        provider: dto.provider as any,
        method: dto.provider,
        status: dto.provider === 'cod' ? 'cod_pending' : 'pending',
        amount: order.grandTotal,
      },
    });

    return {
      paymentId: payment.id,
      provider: dto.provider,
      status: payment.status,
      redirectUrl: dto.provider === 'cod' ? null : `/payments/${dto.provider}/redirect/${payment.id}`,
    };
  }

  async handleWebhook(provider: string, payload: any) {
    await this.reconciliationQueue.add(
      'reconcile',
      {
        provider,
        payload,
        receivedAt: new Date().toISOString(),
      },
      {
        attempts: 10,
        backoff: { type: 'exponential', delay: 30_000 },
        removeOnComplete: true,
      },
    );

    return { received: true };
  }
}
