import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { AbandonedCartProcessor } from './processors/abandoned-cart.processor';
import { AnalyticsAggregationProcessor } from './processors/analytics-aggregation.processor';
import { CourierProcessor } from './processors/courier.processor';
import { InvoiceProcessor } from './processors/invoice.processor';
import { LowStockProcessor } from './processors/low-stock.processor';
import { PaymentReconciliationProcessor } from './processors/payment-reconciliation.processor';
import { SmsProcessor } from './processors/sms.processor';

@Module({
  imports: [
    BullModule.registerQueue(
      { name: 'abandoned-cart' },
      { name: 'payment-reconciliation' },
      { name: 'invoice' },
      { name: 'courier' },
      { name: 'sms' },
      { name: 'low-stock' },
      { name: 'analytics-aggregation' },
    ),
  ],
  providers: [
    AbandonedCartProcessor,
    PaymentReconciliationProcessor,
    InvoiceProcessor,
    CourierProcessor,
    SmsProcessor,
    LowStockProcessor,
    AnalyticsAggregationProcessor,
  ],
})
export class WorkersModule {}
