import { Injectable, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly cliente = new Redis();

  get(key: string): Promise<string | null> {
    return this.cliente.get(key);
  }

  async set(key: string, value: string): Promise<void> {
    await this.cliente.set(key, value);
  }

  async setIfGreater(key: string, value: number): Promise<void> {
    await this.cliente.eval(
      `local current = redis.call('GET', KEYS[1])
       if not current or tonumber(ARGV[1]) > tonumber(current) then
         redis.call('SET', KEYS[1], ARGV[1])
       end`,
      1, key, String(value),
    );
  }

  onModuleDestroy(): void {
    this.cliente.disconnect();
  }
}
