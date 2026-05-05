import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AdjustInventoryDto } from './dto/adjust-inventory.dto';

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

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

    return this.prisma.inventory.upsert({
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
  }
}
