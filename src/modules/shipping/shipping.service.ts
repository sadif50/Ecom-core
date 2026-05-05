import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ShippingService {
  constructor(private readonly prisma: PrismaService) {}

  methods(district?: string, thana?: string) {
    return this.prisma.shippingMethod.findMany({
      where: {
        deletedAt: null,
        isActive: true,
        zone: {
          deletedAt: null,
          isActive: true,
          ...(district ? { district } : {}),
          ...(thana ? { thana } : {}),
        },
      },
      include: { zone: true },
    });
  }

  book(orderId: string, provider = 'manual') {
    return this.prisma.courierShipment.create({
      data: {
        orderId,
        provider: provider as any,
        status: 'booking_requested',
        bookedAt: new Date(),
      },
    });
  }
}
