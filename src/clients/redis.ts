import Redis from 'ioredis';
import { config } from '../config.js';

export const redis = new Redis(config.redis.url, { lazyConnect: true });

redis.on('error', (err) => console.error('[Redis] error:', err.message));

const BLOCK_TTL_SECONDS = 120;

export async function isBlocked(chatId: string): Promise<boolean> {
    const val = await redis.get(`${chatId}_block`);
    return val === 'true';
}

export async function blockChat(chatId: string, ttl = BLOCK_TTL_SECONDS): Promise<void> {
    await redis.set(`${chatId}_block`, 'true', 'EX', ttl);
}

export async function pushMessage(chatId: string, text: string): Promise<void> {
    await redis.rpush(chatId, text);
}

export async function getMessageList(chatId: string): Promise<string[]> {
    return redis.lrange(chatId, 0, -1);
}

export async function deleteMessageList(chatId: string): Promise<void> {
    await redis.del(chatId);
}
