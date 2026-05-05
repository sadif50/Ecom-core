import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AddCartItemDto } from './dto/add-cart-item.dto';
import { ApplyCouponDto } from './dto/apply-coupon.dto';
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

  async applyCoupon(cartId: string, dto: ApplyCouponDto) {
    const cart = await this.prisma.cart.findUnique({
      where: { id: cartId },
      include: { items: true },
    });

    if (!cart || cart.status !== 'active') {
      throw new NotFoundException('Cart not found or not active');
    }

    const now = new Date();
    const coupon = await this.prisma.coupon.findFirst({
      where: {
        code: dto.code.trim().toUpperCase(),
        isActive: true,
        deletedAt: null,
        OR: [{ startsAt: null }, { startsAt: { lte: now } }],
      },
    });

    if (!coupon) {
      throw new BadRequestException('Invalid or expired coupon code');
    }

    if (coupon.endsAt && coupon.endsAt < now) {
      throw new BadRequestException('Coupon has expired');
    }

    if (coupon.usageLimit && coupon.usageCount >= coupon.usageLimit) {
      throw new BadRequestException('Coupon usage limit reached');
    }

    const subtotal = Number(cart.subtotal);
    if (coupon.minOrderAmount && subtotal < Number(coupon.minOrderAmount)) {
      throw new BadRequestException(
        `Minimum order amount of ${coupon.minOrderAmount} BDT required`,
      );
    }

    let discountTotal = 0;
    if (coupon.type === 'percentage') {
      discountTotal = subtotal * (Number(coupon.value) / 100);
      if (coupon.maxDiscountAmount) {
        discountTotal = Math.min(discountTotal, Number(coupon.maxDiscountAmount));
      }
    } else if (coupon.type === 'fixed_amount') {
      discountTotal = Math.min(Number(coupon.value), subtotal);
    } else if (coupon.type === 'free_shipping') {
      // Zero out shipping
      await this.prisma.cart.update({
        where: { id: cartId },
        data: { shippingTotal: 0 },
      });
    }

    const grandTotal = subtotal - discountTotal + Number(cart.shippingTotal);

    return this.prisma.cart.update({
      where: { id: cartId },
      data: {
        discountTotal,
        grandTotal: coupon.type === 'free_shipping' ? subtotal - discountTotal : grandTotal,
      },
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
