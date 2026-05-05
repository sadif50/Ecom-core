import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AddCartItemDto } from './dto/add-cart-item.dto';
import { CreateCartDto } from './dto/create-cart.dto';

@Injectable()
export class CartService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateCartDto) {
    return this.prisma.cart.create({
      data: {
        customerId: dto.customerId,
        sessionId: dto.sessionId,
      },
    });
  }

  get(id: string) {
    return this.prisma.cart.findUnique({
      where: { id },
      include: {
        items: {
          include: {
            product: true,
            variant: true,
          },
        },
      },
    });
  }

  async addItem(cartId: string, dto: AddCartItemDto) {
    const variant = await this.prisma.productVariant.findFirst({
      where: { id: dto.variantId, deletedAt: null, isActive: true },
      include: { product: true },
    });

    if (!variant || variant.product.deletedAt) {
      throw new NotFoundException('Variant not found');
    }

    const unitPrice = Number(variant.price);
    const totalPrice = unitPrice * dto.quantity;

    await this.prisma.cartItem.upsert({
      where: { cartId_variantId: { cartId, variantId: dto.variantId } },
      create: {
        cartId,
        productId: variant.productId,
        variantId: variant.id,
        quantity: dto.quantity,
        unitPrice,
        totalPrice,
      },
      update: {
        quantity: { increment: dto.quantity },
        totalPrice: { increment: totalPrice },
      },
    });

    return this.recalculate(cartId);
  }

  async recalculate(cartId: string) {
    const cart = await this.prisma.cart.findUniqueOrThrow({
      where: { id: cartId },
      include: { items: true },
    });

    const subtotal = cart.items.reduce((sum, item) => sum + Number(item.totalPrice), 0);
    const grandTotal = subtotal - Number(cart.discountTotal) + Number(cart.shippingTotal);

    return this.prisma.cart.update({
      where: { id: cartId },
      data: { subtotal, grandTotal },
      include: {
        items: {
          include: {
            product: true,
            variant: true,
          },
        },
      },
    });
  }
}
