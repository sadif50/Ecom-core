import { IsIn, IsObject, IsOptional, IsString } from 'class-validator';

export class CheckoutDto {
  @IsString()
  cartId: string;

  @IsObject()
  customer: {
    name: string;
    phone: string;
    email?: string;
  };

  @IsObject()
  shippingAddress: Record<string, string>;

  @IsOptional()
  @IsObject()
  billingAddress?: Record<string, string>;

  @IsIn(['cod', 'bkash', 'nagad', 'sslcommerz'])
  paymentMethod: 'cod' | 'bkash' | 'nagad' | 'sslcommerz';

  @IsOptional()
  @IsString()
  shippingMethodId?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
