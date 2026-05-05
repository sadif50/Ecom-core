import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';

@Processor('courier')
export class CourierProcessor extends WorkerHost {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async process(job: Job<{ orderId: string }>) {
    const order = await this.prisma.order.findUnique({ where: { id: job.data.orderId } });
    if (!order) {
      return { skipped: true };
    }

    const shipment = await this.prisma.courierShipment.create({
      data: {
        orderId: order.id,
        provider: 'manual',
        status: job.name,
        bookedAt: new Date(),
      },
    });

    return { shipmentId: shipment.id };
  }
}
