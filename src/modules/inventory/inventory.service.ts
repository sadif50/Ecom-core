import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { AdjustInventoryDto } from './dto/adjust-inventory.dto';

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue('low-stock') private readonly lowStockQueue: Queue,
  ) {}

  list() {
    return this.prisma.inventory.findMany({
      include: {
        product: true,
        variant: true,
        warehouse: true,
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async adjust(dto: AdjustInventoryDto) {
    const variant = await this.prisma.productVariant.findUniqueOrThrow({
      where: { id: dto.variantId },
      select: { productId: true },
    });

    const inventory = await this.prisma.inventory.upsert({
      where: {
        variantId_warehouseId: {
          variantId: dto.variantId,
          warehouseId: dto.warehouseId,
        },
      },
      create: {
        productId: variant.productId,
        variantId: dto.variantId,
        warehouseId: dto.warehouseId,
        quantityOnHand: dto.quantityOnHand,
        reorderLevel: dto.reorderLevel,
      },
      update: {
        quantityOnHand: dto.quantityOnHand,
        reorderLevel: dto.reorderLevel,
      },
    });

    // Trigger low-stock check if quantity is at or below reorder level
    if (inventory.reorderLevel > 0 && inventory.quantityOnHand <= inventory.reorderLevel) {
      await this.lowStockQueue.add('check', { inventoryId: inventory.id });
    }

    return inventory;
  }
}
