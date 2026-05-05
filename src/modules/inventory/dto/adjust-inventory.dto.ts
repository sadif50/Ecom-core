import { IsInt, IsString, Min } from 'class-validator';

export class AdjustInventoryDto {
  @IsString()
  variantId: string;

  @IsString()
  warehouseId: string;

  @IsInt()
  @Min(0)
  quantityOnHand: number;

  @IsInt()
  @Min(0)
  reorderLevel = 0;
}
