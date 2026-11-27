import { ValidationPipe } from '@nestjs/common';
import { CreatePostDto } from './dto/create-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';

// Exercise the same validation boundary used by the HTTP controller.
describe('Post request validation', () => {
  const pipe = new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  const validate = (
    body: unknown,
    metatype: typeof CreatePostDto | typeof UpdatePostDto = CreatePostDto,
  ) => pipe.transform(body, { type: 'body', metatype });
  it('accepts a decimal string and trims names', async () => {
    await expect(
      validate({
        name: ' Camera ',
        description: 'A camera',
        startingPrice: '12.50',
      }),
    ).resolves.toMatchObject({ name: 'Camera', startingPrice: '12.50' });
  });
  it.each(['0', '-1', '1.234', '1e3', 10])(
    'rejects invalid money %s',
    async (startingPrice) => {
      await expect(
        validate({ name: 'Camera', description: 'A camera', startingPrice }),
      ).rejects.toThrow();
    },
  );
  it('rejects owner injection', async () => {
    await expect(
      validate({
        name: 'Camera',
        description: 'A camera',
        startingPrice: '10',
        userId: 'other',
      }),
    ).rejects.toThrow();
  });
  it('rejects null required fields in PATCH but permits clearing the image', async () => {
    await expect(validate({ name: null }, UpdatePostDto)).rejects.toThrow();
    await expect(
      validate({ image: null }, UpdatePostDto),
    ).resolves.toMatchObject({ image: null });
  });
});
