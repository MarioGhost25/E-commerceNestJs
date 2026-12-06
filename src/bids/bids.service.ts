import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuctionStatus, Post } from 'src/post/entities/post.entity';
import { RedisService } from 'src/redis/redis.service';
import { CreateBidDto } from './dto/create-bid.dto';
import { Bid } from './entities/bid.entity';

@Injectable()
export class BidsService {
  private readonly logger = new Logger(BidsService.name);

  constructor(
    @InjectRepository(Bid)
    private readonly bidRepository: Repository<Bid>,
    private readonly redis: RedisService,
  ) {}

  async createBid({ postId, bid }: CreateBidDto, userId: string) {
    const savedBid = await this.bidRepository.manager.transaction(
      'READ COMMITTED',
      async (manager) => {
        const post = await manager.findOne(Post, {
          where: { id: postId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!post) throw new NotFoundException('Post not found');
        if (post.status === AuctionStatus.Closed) {
          throw new ConflictException('The auction is already closed');
        }

        if (post.userId === userId)
          throw new ForbiddenException(
            'Owners cannot bid on their own auctions',
          );

        const highest = await manager.findOne(Bid, {
          select: { bid: true },
          where: { postId },
          order: { bid: 'DESC' },
        });
        const currentBid = highest?.bid ?? post.startingPrice;
        if (bid <= Number(currentBid)) {
          throw new BadRequestException(
            `The bid must exceed the current amount of ${currentBid}`,
          );
        }

        return manager.save(Bid, { postId, bid, userId });
      },
    );

    try {
      await this.redis.setIfGreater(`auction:${postId}:highestBid`, bid);
    } catch (error) {
      this.logger.warn(`Bid saved, but updating Redis failed: ${error}`);
    }
    return savedBid;
  }

  async requestCurrentBid(postId: string) {
    await this.bidRepository.manager.transaction(
      'READ COMMITTED',
      async (manager) => {
        const post = await manager.findOne(Post, {
          where: { id: postId },
        });

        if (!post) throw new NotFoundException('Post not found');

        if (post.status === AuctionStatus.Closed)
          throw new ForbiddenException('The auction is already closed');

        const highestBid = await manager.findOne(Bid, {
          where: { postId },
          order: { bid: 'DESC', createdAt: 'ASC', id: 'ASC' },
        });

        return highestBid?.bid ?? post.startingPrice;
      },
    );
  }

  async closeAuction(postId: string, userId: string) {
    return this.bidRepository.manager.transaction(
      'READ COMMITTED',
      async (manager) => {
        const post = await manager.findOne(Post, {
          where: { id: postId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!post) throw new NotFoundException('Post not found');
        if (post.userId !== userId) {
          throw new ForbiddenException('Only the owner can close the auction');
        }
        if (post.status === AuctionStatus.Closed) {
          throw new ConflictException('The auction is already closed');
        }

        await manager.update(Post, postId, { status: AuctionStatus.Closed });
        const winningBid = await manager.findOne(Bid, {
          where: { postId },
          order: { bid: 'DESC', createdAt: 'ASC', id: 'ASC' },
        });
        return { postId, status: AuctionStatus.Closed, winningBid };
      },
    );
  }
}
