import OpenAI from 'openai';
import { config } from '../config.js';
import { blockChat } from '../clients/redis.js';
import { sendText } from '../clients/meta.js';
import { supabase } from '../clients/supabase.js';

const openai = new OpenAI({ apiKey: config.openai.apiKey });

export async function detectsHumanRequest(text: string): Promise<boolean> {
    const response = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
            {
                role: 'system',
                content: 'Classifique se o texto contem explicitamente pedido de atendente humano. Responda apenas "sim" ou "nao".',
            },
            { role: 'user', content: text },
        ],
        max_tokens: 5,
    });

    return response.choices[0]?.message?.content?.toLowerCase().includes('sim') ?? false;
}

export async function summarizeConversation(sessionid: string): Promise<string> {
    const { data } = await supabase
        .from('n8n_chat_histories')
        .select('message')
        .eq('session_id', sessionid)
        .order('id', { ascending: true });

    if (!data?.length) return 'Sem historico de conversa.';

    const lines = data
        .map((row) => {
            const msg = row.message as { type?: string; content?: string };
            return `${msg.type === 'human' ? 'Cliente' : 'Ita'}: ${msg.content ?? ''}`;
        })
        .join('\n');

    const response = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
            { role: 'system', content: 'Faca um resumo conciso da conversa para o atendente humano. Sem emojis.' },
            { role: 'user', content: lines },
        ],
    });

    return response.choices[0]?.message?.content ?? 'Resumo indisponivel.';
}

export async function triggerHumanHandoff(params: {
    chatId: string;
    phone: string;
    sessionid: string;
    agentPhone: string;
}): Promise<void> {
    await blockChat(params.chatId, 120);

    const summary = await summarizeConversation(params.sessionid);

    if (params.agentPhone) {
        await sendText(
            params.agentPhone,
            `Atendimento Humano Solicitado:\n\n${summary}\n\nCliente: wa.me/${params.phone}`,
        );
    }
}
