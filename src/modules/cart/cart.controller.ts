import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { AddCartItemDto } from './dto/add-cart-item.dto';
import { ApplyCouponDto } from './dto/apply-coupon.dto';
import { CreateCartDto } from './dto/create-cart.dto';
import { CartService } from './cart.service';

@Controller('cart')
export class CartController {
  constructor(private readonly cart: CartService) {}

  @Post()
  create(@Body() dto: CreateCartDto) {
    return this.cart.create(dto);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.cart.get(id);
  }

  @Post(':id/items')
  addItem(@Param('id') id: string, @Body() dto: AddCartItemDto) {
    return this.cart.addItem(id, dto);
  }

  @Post(':id/coupon')
  applyCoupon(@Param('id') id: string, @Body() dto: ApplyCouponDto) {
    return this.cart.applyCoupon(id, dto);
  }
}
