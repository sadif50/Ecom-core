import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { PrismaService } from '../prisma/prisma.service';
import { CheckoutDto } from './dto/checkout.dto';

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue('invoice') private readonly invoiceQueue: Queue,
    @InjectQueue('sms') private readonly smsQueue: Queue,
    @InjectQueue('courier') private readonly courierQueue: Queue,
  ) {}

  list(query: PaginationDto) {
    return this.prisma.order.findMany({
      take: query.limit,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: { createdAt: 'desc' },
      include: { items: true, payments: true, shipments: true },
    });
  }

  get(id: string) {
    return this.prisma.order.findUnique({
      where: { id },
      include: { items: true, payments: true, shipments: true },
    });
  }

  async checkout(dto: CheckoutDto) {
    const cart = await this.prisma.cart.findUnique({
      where: { id: dto.cartId },
      include: {
        items: {
          include: {
            product: true,
            variant: true,
          },
        },
      },
    });

    if (!cart || cart.status !== 'active' || cart.items.length === 0) {
      throw new BadRequestException('Cart is not checkout-ready');
    }

    const order = await this.prisma.$transaction(async (tx) => {
      for (const item of cart.items) {
        const inventory = await tx.inventory.findFirst({
          where: { variantId: item.variantId },
          orderBy: { quantityOnHand: 'desc' },
        });

        if (!inventory || inventory.quantityOnHand - inventory.quantityReserved < item.quantity) {
          throw new BadRequestException(`Insufficient inventory for ${item.variant.title}`);
        }

        await tx.inventory.update({
          where: { id: inventory.id },
          data: { quantityReserved: { increment: item.quantity } },
        });
      }

      const customer = await tx.customer.upsert({
        where: { phone: dto.customer.phone },
        create: {
          name: dto.customer.name,
          phone: dto.customer.phone,
          email: dto.customer.email,
        },
        update: {
          name: dto.customer.name,
          email: dto.customer.email,
        },
      });

      const orderNo = `BD-${Date.now()}`;
      const createdOrder = await tx.order.create({
        data: {
          orderNo,
          customerId: customer.id,
          status: dto.paymentMethod === 'cod' ? 'confirmed' : 'pending',
          paymentStatus: dto.paymentMethod === 'cod' ? 'cod_pending' : 'pending',
          fulfillmentStatus: 'reserved',
          subtotal: cart.subtotal,
          discountTotal: cart.discountTotal,
          shippingTotal: cart.shippingTotal,
          grandTotal: cart.grandTotal,
          customerSnapshot: dto.customer,
          shippingAddress: dto.shippingAddress,
          billingAddress: dto.billingAddress ?? dto.shippingAddress,
          notes: dto.notes,
          placedAt: new Date(),
          items: {
            create: cart.items.map((item) => ({
              productId: item.productId,
              variantId: item.variantId,
              sku: item.variant.sku,
              name: item.product.name,
              variantTitle: item.variant.title,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              totalPrice: item.totalPrice,
              costPrice: item.variant.costPrice,
              metadata: (item.metadata ?? {}) as any,
            })),
          },
          payments: {
            create: {
              provider: dto.paymentMethod as any,
              method: dto.paymentMethod,
              status: dto.paymentMethod === 'cod' ? 'cod_pending' : 'pending',
              amount: cart.grandTotal,
            },
          },
        },
        include: { items: true, payments: true },
      });

      await tx.cart.update({
        where: { id: cart.id },
        data: { status: 'converted' },
      });

      return createdOrder;
    });

    await this.invoiceQueue.add('generate', { orderId: order.id });
    await this.smsQueue.add('send-order-confirmation', { orderId: order.id });
    if (dto.paymentMethod === 'cod') {
      await this.courierQueue.add('book-cod-shipment', { orderId: order.id });
    }

    return order;
  }

  async confirm(id: string) {
    const order = await this.prisma.order.findUnique({ where: { id } });
    if (!order) {
      throw new NotFoundException('Order not found');
    }

    return this.prisma.order.update({
      where: { id },
      data: { status: 'confirmed' },
    });
  }
}
