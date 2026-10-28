import { isBlocked, pushMessage, getMessageList, deleteMessageList } from '../clients/redis.js';
import { getOrCreateSession } from '../session/manager.js';
import { saveChatMessage, upsertChat, supabase } from '../clients/supabase.js';
import { runAgent } from '../ai/agent.js';
import { sendZernioText } from '../clients/zernio.js';
import { splitMessage } from '../messaging/splitter.js';
import { detectsHumanRequest, triggerHumanHandoff } from '../human-handoff/handler.js';
import { config } from '../config.js';
import type { ChatCompletionMessageParam } from 'openai/resources/index.js';

function sleep(ms: number): Promise<void> {
    return new Promise((r) => setTimeout(r, ms));
}

export interface ZernioWebhookBody {
    event?: string;
    message?: {
        id?: string;
        conversationId?: string;
        platform?: string;
        direction?: string;
        text?: string | null;
        attachments?: Array<{ type?: string; url?: string }>;
        sender?: { name?: string; identifier?: string };
    };
    conversation?: {
        id?: string;
        participantIdentifier?: string;
    };
    account?: {
        accountId?: string;
        platform?: string;
    };
}

export async function handleZernioWebhook(body: ZernioWebhookBody): Promise<void> {
    if (body.event !== 'message.received') return;
    if (body.message?.direction !== 'incoming') return;
    if (body.message?.platform !== 'whatsapp') return;

    const conversationId = body.message.conversationId;
    if (!conversationId) return;

    const messageText = body.message.text;
    if (!messageText?.trim()) return;

    // Extrair telefone do remetente para gerenciamento de sessão
    const phone =
        body.conversation?.participantIdentifier ??
        body.message.sender?.identifier ??
        '';

    if (!phone) {
        console.warn('[Zernio] Mensagem sem telefone identificado, conversation:', conversationId);
        return;
    }

    // Normalizar: remover + do início para manter consistência com Meta
    const chatId = phone.startsWith('+') ? phone.slice(1) : phone;

    if (config.allowedPhones.length > 0 && !config.allowedPhones.includes(chatId)) {
        console.log(`[Zernio] Número não autorizado ignorado: ${chatId}`);
        return;
    }

    if (await isBlocked(chatId)) return;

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

    await saveChatMessage({ phone: chatId, sessionid, userMessage: allText, botMessage: reply, messageType: 'text' });
    await upsertChat(chatId, sessionid);

    const wantsHuman = await detectsHumanRequest(allText);
    if (wantsHuman) {
        await triggerHumanHandoff({ chatId, phone: chatId, sessionid, agentPhone: config.humanAgentPhone });
    }

    // Enviar resposta via Zernio (pode ter múltiplas partes)
    const CHAR_THRESHOLD = 90;
    if (reply.length <= CHAR_THRESHOLD) {
        await sendZernioText(conversationId, reply);
    } else {
        const parts = await splitMessage(reply);
        for (const part of parts) {
            await sendZernioText(conversationId, part);
            await sleep(1000);
        }
    }
}
