import {
  UseFilters,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { CurrentUser } from 'src/auth/decorators/get-user.decorator';
import { AllExceptionsFilter } from 'src/common/ws.exeption-filter';
import { BidsService } from './bids.service';
import { CloseAuctionDto } from './dto/close-auction.dto';
import { CreateBidDto } from './dto/create-bid.dto';
import { WsAuthGuard } from './guards/ws-auth.guard';

@WebSocketGateway()
@UseFilters(AllExceptionsFilter)
@UseGuards(WsAuthGuard)
@UsePipes(new ValidationPipe())
export class BidsGateway {
  constructor(private readonly bidsService: BidsService) {}

  @WebSocketServer()
  server!: Server;

  @SubscribeMessage('create_bid')
  async create(
    @MessageBody() createBidDto: CreateBidDto,
    @ConnectedSocket() client: Socket,
    @CurrentUser('id') userId: string,
  ) {
    console.log('Bid received from socket:', client.id);
    console.log(userId);

    const savedBid = await this.bidsService.createBid(createBidDto, userId);
    this.server.emit('create_bid', createBidDto);
    return savedBid;
  }

  @SubscribeMessage('request_current_bid')
  async requestCurrentBid() {}

  @SubscribeMessage('close_auction')
  async closeAuction(
    @MessageBody() dto: CloseAuctionDto,
    @CurrentUser('id') userId: string,
  ) {
    const result = await this.bidsService.closeAuction(dto.postId, userId);
    this.server.emit('close_auction', result);
    return result;
  }
}
