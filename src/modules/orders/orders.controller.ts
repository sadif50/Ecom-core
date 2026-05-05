import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { CheckoutDto } from './dto/checkout.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { OrdersService } from './orders.service';

@Controller()
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post('checkout')
  checkout(@Body() dto: CheckoutDto) {
    return this.orders.checkout(dto);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions('orders.read')
  @Get('admin/orders')
  list(@Query() query: PaginationDto) {
    return this.orders.list(query);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions('orders.read')
  @Get('admin/orders/:id')
  get(@Param('id') id: string) {
    return this.orders.get(id);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions('orders.write')
  @Patch('admin/orders/:id/status')
  updateStatus(@Param('id') id: string, @Body() dto: UpdateOrderStatusDto) {
    return this.orders.updateStatus(id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions('orders.write')
  @Patch('admin/orders/:id/confirm')
  confirm(@Param('id') id: string) {
    return this.orders.confirm(id);
  }
}
