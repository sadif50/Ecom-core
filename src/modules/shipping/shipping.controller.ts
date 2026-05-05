import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { ShippingService } from './shipping.service';

@Controller()
export class ShippingController {
  constructor(private readonly shipping: ShippingService) {}

  @Get('shipping/methods')
  methods(@Query('district') district?: string, @Query('thana') thana?: string) {
    return this.shipping.methods(district, thana);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions('orders.write')
  @Post('admin/orders/:id/book-courier')
  book(@Param('id') orderId: string, @Body() body: { provider?: string }) {
    return this.shipping.book(orderId, body.provider);
  }
}
