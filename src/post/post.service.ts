import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreatePostDto } from './dto/create-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { Repository } from 'typeorm';
import { Post } from './entities/post.entity';
import { InjectRepository } from '@nestjs/typeorm';

@Injectable()
export class PostService {
  constructor(
    @InjectRepository(Post)
    private readonly postRepository: Repository<Post>,
  ) {}

  async create(createPostDto: CreatePostDto, userId: string) {
    const post = this.postRepository.create({
      ...createPostDto,
      userId,
    });

    return this.postRepository.save(post);
  }

  async findAll(page = 1, limit = 20) {
    const [items, total] = await this.postRepository.findAndCount({
      skip: (page - 1) * limit,
      take: limit,
      order: { createdAt: 'DESC', id: 'DESC' },
    });
    return { items, total, page, limit };
  }

  async findOne(id: string) {
    const post = await this.postRepository.findOneBy({ id });
    if (!post) throw new NotFoundException('Post not found');
    return post;
  }

  async update(id: string, updatePostDto: UpdatePostDto, userId: string) {
    if (Object.values(updatePostDto).every((value) => value === undefined)) {
      throw new BadRequestException('Provide at least one field to update');
    }
    const post = await this.findOne(id);
    this.checkOwner(post, userId);
    const result = await this.postRepository.update(
      { id, userId },
      updatePostDto,
    );
    if (!result.affected) throw new NotFoundException('Post not found');
    return this.findOne(id);
  }

  async remove(id: string, userId: string): Promise<void> {
    const post = await this.findOne(id);
    this.checkOwner(post, userId);
    const result = await this.postRepository.delete({ id, userId });
    if (!result.affected) throw new NotFoundException('Post not found');
  }

  private checkOwner(post: Post, userId: string): void {
    if (post.userId !== userId)
      throw new ForbiddenException('Only the owner can modify this post');
  }
}
