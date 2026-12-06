import { IsNumber, IsUUID } from "class-validator";

export class CreateBidDto {

    @IsNumber()
    bid!: number

    @IsUUID()
    postId!: string
}
