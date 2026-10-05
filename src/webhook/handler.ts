import { isBlocked, pushMessage, getMessageList, deleteMessageList } from '../clients/redis.js';
import { getOrCreateSession } from '../session/manager.js';
import { saveChatMessage, upsertChat, supabase } from '../clients/supabase.js';
import { getMediaBase64 } from '../clients/meta.js';
import { transcribeAudio } from '../media/transcription.js';
import { describeImage } from '../media/vision.js';
import { runAgent } from '../ai/agent.js';
import { sendResponse } from '../messaging/sender.js';
import { detectsHumanRequest, triggerHumanHandoff } from '../human-handoff/handler.js';
import { config } from '../config.js';
import type { ChatCompletionMessageParam } from 'openai/resources/index.js';

function sleep(ms: number): Promise<void> {
    return new Promise((r) => setTimeout(r, ms));
}

interface MetaMessage {
    from?: string;
    id?: string;
    type?: string;
    text?: { body?: string };
    audio?: { id?: string; mime_type?: string };
    image?: { id?: string; caption?: string; mime_type?: string };
}

export interface WebhookBody {
    object?: string;
    entry?: Array<{
        changes?: Array<{
            value?: {
                messages?: MetaMessage[];
                statuses?: Array<{ id?: string; status?: string }>;
            };
        }>;
    }>;
}

function extractMessage(body: WebhookBody): MetaMessage | null {
    return body.entry?.[0]?.changes?.[0]?.value?.messages?.[0] ?? null;
}

export async function handleWebhook(body: WebhookBody): Promise<void> {
    const msg = extractMessage(body);
    if (!msg?.from || !msg.id) return;

    const chatId = msg.from;
    const messageType = msg.type ?? '';

    if (!messageType || messageType === 'reaction' || messageType === 'status') return;

    // Whitelist: se ALLOWED_PHONES estiver configurado, ignora outros números
    if (config.allowedPhones.length > 0 && !config.allowedPhones.includes(chatId)) {
        console.log(`[Webhook] Número não autorizado ignorado: ${chatId}`);
        return;
    }

    if (await isBlocked(chatId)) return;

    let messageText = '';

    if (messageType === 'text') {
        messageText = msg.text?.body ?? '';
    } else if (messageType === 'audio') {
        const mediaId = msg.audio?.id;
        if (!mediaId) return;
        try {
            const { base64, mimeType } = await getMediaBase64(mediaId);
            messageText = await transcribeAudio(base64, mimeType);
        } catch (err) {
            console.error('[Audio] erro na transcricao:', err);
            await sendResponse(chatId, 'Nao consegui ouvir o audio. Pode digitar por favor?');
            return;
        }
    } else if (messageType === 'image') {
        const mediaId = msg.image?.id;
        if (!mediaId) return;
        try {
            const { base64 } = await getMediaBase64(mediaId);
            messageText = await describeImage(base64, msg.image?.caption ?? '');
        } catch (err) {
            console.error('[Image] erro na analise:', err);
            messageText = msg.image?.caption ?? '';
        }
    } else {
        return;
    }

    if (!messageText.trim()) return;

    // Debounce: acumula mensagens por 10s e processa tudo junto
    await pushMessage(chatId, messageText);
    await sleep(10_000);

    const messages = await getMessageList(chatId);
    if (!messages.length || messages[messages.length - 1] !== messageText) return;

    const allText = messages.join('\n');
    await deleteMessageList(chatId);

    const client = await getOrCreateSession(chatId);
    const sessionid = client.sessionid;

    const { data: historyRows } = await supabase
        .from('n8n_chat_histories')
        .select('message')
        .eq('session_id', sessionid)
        .order('id', { ascending: false })
        .limit(20);

    const history: ChatCompletionMessageParam[] = (historyRows ?? [])
        .reverse()
        .map((row) => {
            const m = row.message as { type?: string; content?: string };
            return {
                role: (m.type === 'human' ? 'user' : 'assistant') as 'user' | 'assistant',
                content: m.content ?? '',
            };
        });

    const reply = await runAgent({ message: allText, sessionid, history });
    if (!reply) return;

    await supabase.from('n8n_chat_histories').insert([
        { session_id: sessionid, message: { type: 'human', content: allText } },
        { session_id: sessionid, message: { type: 'ai', content: reply } },
    ]);

    await saveChatMessage({ phone: chatId, sessionid, userMessage: allText, botMessage: reply, messageType });
    await upsertChat(chatId, sessionid);

    const wantsHuman = await detectsHumanRequest(allText);
    if (wantsHuman) {
        await triggerHumanHandoff({ chatId, phone: chatId, sessionid, agentPhone: config.humanAgentPhone });
    }

    await sendResponse(chatId, reply, false);
}
