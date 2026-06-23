import cron from 'node-cron';
import OpenAI from 'openai';
import { supabase } from '../clients/supabase.js';
import { sendText } from '../clients/meta.js';
import { config } from '../config.js';

const openai = new OpenAI({ apiKey: config.openai.apiKey });

type ConversationStatus = 'pendente_resposta' | 'encerrada' | 'sem_resposta';

async function classifyConversation(text: string): Promise<ConversationStatus> {
    const response = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
            {
                role: 'system',
                content: `Classifique a conversa:
- pendente_resposta: cliente ficou de fornecer ou confirmar algo
- encerrada: houve desfecho e o agente se despediu
- sem_resposta: cliente nao respondeu mais
Responda apenas com uma das tres palavras.`,
            },
            { role: 'user', content: text },
        ],
        max_tokens: 20,
    });

    const answer = (response.choices[0]?.message?.content ?? '').trim().toLowerCase();
    if (answer.includes('encerrada')) return 'encerrada';
    if (answer.includes('sem_resposta')) return 'sem_resposta';
    return 'pendente_resposta';
}

async function generateFollowUp(text: string): Promise<string> {
    const response = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
            {
                role: 'system',
                content: 'Crie uma mensagem curta e natural de follow-up para cliente que nao respondeu. Ex: "Oi.. ainda esta ai?". Apenas a mensagem, sem explicacoes.',
            },
            { role: 'user', content: `Historico:\n${text}` },
        ],
    });

    return response.choices[0]?.message?.content ?? 'Oi, ainda esta por ai?';
}

async function runFollowUp(): Promise<void> {
    const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000).toISOString();

    const { data: staleChats } = await supabase
        .from('chats')
        .select('phone, conversation_id, updated_at')
        .lte('updated_at', twoMinutesAgo)
        .eq('app', 'itamoving');

    if (!staleChats?.length) return;

    for (const chat of staleChats) {
        const { data: msgs } = await supabase
            .from('chat_messages')
            .select('user_message, bot_message, created_at')
            .eq('phone', chat.phone)
            .eq('active', true)
            .order('created_at', { ascending: true });

        if (!msgs?.length) continue;

        const conversationText = msgs
            .map((m) => `- agente: ${m.bot_message}\n- cliente: ${m.user_message ?? ''}`)
            .join('\n\n');

        const status = await classifyConversation(conversationText);

        if (status === 'encerrada') {
            await supabase.from('chat_messages').update({ active: false }).eq('phone', chat.phone);
            continue;
        }

        const followUp = await generateFollowUp(conversationText);
        await sendText(chat.phone, followUp);

        await supabase.from('chat_messages').insert({
            phone: chat.phone,
            conversation_id: chat.phone,
            bot_message: followUp,
            message_type: 'follow_up',
            data: new Date().toLocaleDateString('pt-BR'),
            active: true,
        });

        await supabase.from('chat_messages').update({ active: false }).eq('phone', chat.phone);
    }
}

export function startFollowUpScheduler(): void {
    cron.schedule('*/2 * * * *', () => {
        runFollowUp().catch((err) => console.error('[FollowUp] erro:', err.message));
    });
    console.log('[FollowUp] Scheduler iniciado (a cada 2 min)');
}
