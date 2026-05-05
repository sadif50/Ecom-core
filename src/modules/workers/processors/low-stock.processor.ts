import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';

@Processor('low-stock')
export class LowStockProcessor extends WorkerHost {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async process(job: Job) {
    const lowStockItems = await this.prisma.inventory.findMany({
      where: {
        quantityOnHand: { lte: this.prisma.inventory.fields.reorderLevel as any },
      },
      include: {
        product: { select: { name: true, sku: true } },
        variant: { select: { title: true, sku: true } },
        warehouse: { select: { name: true, code: true } },
      },
    });

    // Use raw query for proper column comparison
    const items = await this.prisma.$queryRaw<
      { id: string; product_name: string; variant_title: string; warehouse_name: string; quantity_on_hand: number; reorder_level: number }[]
    >`
      SELECT i.id, p.name as product_name, pv.title as variant_title,
             w.name as warehouse_name, i.quantity_on_hand, i.reorder_level
      FROM inventory i
      JOIN products p ON p.id = i.product_id
      JOIN product_variants pv ON pv.id = i.variant_id
      JOIN warehouses w ON w.id = i.warehouse_id
      WHERE i.quantity_on_hand - i.quantity_reserved <= i.reorder_level
        AND i.reorder_level > 0
    `;

    for (const item of items) {
      await this.prisma.notification.create({
        data: {
          recipientType: 'admin',
          channel: 'system',
          templateKey: 'low_stock_alert',
          subject: `Low stock: ${item.product_name} - ${item.variant_title}`,
          body: `${item.product_name} (${item.variant_title}) at ${item.warehouse_name} has ${item.quantity_on_hand} units, below reorder level of ${item.reorder_level}`,
          payload: { inventoryId: item.id } as any,
          status: 'pending',
        },
      });
    }

    return { alertsCreated: items.length };
  }
}
