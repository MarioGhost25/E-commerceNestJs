import { Module } from '@nestjs/common';
import { BidsService } from './bids.service';
import { BidsGateway } from './bids.gateway';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Bid } from './entities/bid.entity';
import { AuthModule } from 'src/auth/auth.module';
import { PostModule } from 'src/post/post.module';
import { RedisModule } from 'src/redis/redis.module';


@Module({
  imports: [TypeOrmModule.forFeature([Bid]), AuthModule, PostModule, RedisModule],
  providers: [BidsGateway, BidsService],
  exports: [TypeOrmModule]
})
export class BidsModule {}
