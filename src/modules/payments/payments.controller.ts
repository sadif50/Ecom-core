import { Body, Controller, Param, Post } from '@nestjs/common';
import { InitiatePaymentDto } from './dto/initiate-payment.dto';
import { PaymentsService } from './payments.service';

@Controller()
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post('payments/initiate')
  initiate(@Body() dto: InitiatePaymentDto) {
    return this.payments.initiate(dto);
  }

  @Post('webhooks/payments/:provider')
  webhook(@Param('provider') provider: string, @Body() payload: unknown) {
    return this.payments.handleWebhook(provider, payload);
  }
}
