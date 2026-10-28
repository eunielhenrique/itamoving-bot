import 'dotenv/config';
import Fastify from 'fastify';
import { handleWebhook, type WebhookBody } from './webhook/handler.js';
import { handleZernioWebhook, type ZernioWebhookBody } from './webhook/zernio-handler.js';
import { redis } from './clients/redis.js';
import { startReminderScheduler } from './schedulers/reminders.js';
import { startFollowUpScheduler } from './schedulers/followup.js';
import { config } from './config.js';

const app = Fastify({ logger: true });

// Meta webhook verification (GET)
app.get<{ Querystring: Record<string, string> }>('/webhook/itamoving', async (request, reply) => {
    const q = request.query;
    if (q['hub.mode'] === 'subscribe' && q['hub.verify_token'] === config.meta.verifyToken) {
        return reply.send(q['hub.challenge']);
    }
    return reply.code(403).send('Forbidden');
});

// Meta webhook events (POST)
app.post<{ Body: WebhookBody }>('/webhook/itamoving', async (request, reply) => {
    reply.send({ ok: true });
    handleWebhook(request.body).catch((err) =>
        app.log.error({ err }, 'webhook handler error'),
    );
});

// Zernio webhook (incoming WhatsApp via Zernio)
app.post<{ Body: ZernioWebhookBody }>('/webhook/zernio', async (request, reply) => {
    reply.send({ ok: true });
    handleZernioWebhook(request.body).catch((err) =>
        app.log.error({ err }, 'zernio webhook error'),
    );
});

app.get('/health', async () => ({ status: 'ok', ts: new Date().toISOString() }));

async function start() {
    await redis.connect().catch(() => {});
    startReminderScheduler();
    startFollowUpScheduler();
    await app.listen({ port: config.port, host: '0.0.0.0' });
    console.log(`[Server] Rodando na porta ${config.port}`);
}

start().catch((err) => {
    console.error(err);
    process.exit(1);
});
