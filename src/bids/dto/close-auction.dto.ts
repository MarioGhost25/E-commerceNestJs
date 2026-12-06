import { IsUUID } from 'class-validator';

export class CloseAuctionDto {
  @IsUUID()
  postId!: string;
}
