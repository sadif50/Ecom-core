import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';

@Module({
  imports: [BullModule.registerQueue({ name: 'payment-reconciliation' })],
  controllers: [PaymentsController],
  providers: [PaymentsService],
})
export class PaymentsModule {}
