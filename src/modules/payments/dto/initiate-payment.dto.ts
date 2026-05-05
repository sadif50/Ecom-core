import { IsIn, IsString } from 'class-validator';

export class InitiatePaymentDto {
  @IsString()
  orderId: string;

  @IsIn(['bkash', 'nagad', 'sslcommerz', 'cod'])
  provider: 'bkash' | 'nagad' | 'sslcommerz' | 'cod';
}
