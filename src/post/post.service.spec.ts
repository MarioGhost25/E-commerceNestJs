import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PostService } from './post.service';
import { Post } from './entities/post.entity';

describe('PostService', () => {
  let service: PostService;
  const repository = {
    create: jest.fn(),
    save: jest.fn(),
    findOneBy: jest.fn(),
    findAndCount: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };
  beforeEach(async () => {
    jest.resetAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        PostService,
        { provide: getRepositoryToken(Post), useValue: repository },
      ],
    }).compile();
    service = module.get(PostService);
  });
  it('reports a missing post', async () => {
    repository.findOneBy.mockResolvedValue(null);
    await expect(service.findOne('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
  it('prevents non-owners from editing or deleting', async () => {
    repository.findOneBy.mockResolvedValue({ id: 'post', userId: 'owner' });
    await expect(
      service.update('post', { name: 'New name' }, 'other'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.remove('post', 'other')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(repository.update).not.toHaveBeenCalled();
    expect(repository.delete).not.toHaveBeenCalled();
  });
  it('deletes using both post and owner identifiers', async () => {
    repository.findOneBy.mockResolvedValue({ id: 'post', userId: 'owner' });
    repository.delete.mockResolvedValue({ affected: 1 });
    await service.remove('post', 'owner');
    expect(repository.delete).toHaveBeenCalledWith({
      id: 'post',
      userId: 'owner',
    });
  });
  it('rejects empty updates', async () => {
    await expect(service.update('post', {}, 'owner')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
  it('does not reinsert a post deleted during an update', async () => {
    repository.findOneBy.mockResolvedValue({ id: 'post', userId: 'owner' });
    repository.update.mockResolvedValue({ affected: 0 });
    await expect(
      service.update('post', { name: 'New name' }, 'owner'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(repository.save).not.toHaveBeenCalled();
  });
});
