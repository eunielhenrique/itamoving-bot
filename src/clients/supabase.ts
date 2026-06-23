import { createClient } from '@supabase/supabase-js';
import { config } from '../config.js';

export const supabase = createClient(config.supabase.url, config.supabase.serviceKey);

export interface ClientData {
    id: number;
    telefone: string;
    sessionid: string;
    nome?: string;
    email?: string;
    cpf_cnpj?: string;
}

export async function getClientByPhone(phone: string): Promise<ClientData | null> {
    const { data } = await supabase
        .from('dados_cliente')
        .select('*')
        .eq('telefone', phone)
        .maybeSingle();
    return data;
}

export async function createClient_(phone: string, sessionid: string): Promise<ClientData> {
    const { data, error } = await supabase
        .from('dados_cliente')
        .insert({ telefone: phone, sessionid })
        .select()
        .single();
    if (error) throw error;
    return data;
}

export async function updateClientData(sessionid: string, fields: Record<string, unknown>): Promise<void> {
    const { error } = await supabase
        .from('dados_cliente')
        .update(fields)
        .eq('sessionid', sessionid);
    if (error) throw error;
}

export async function saveChatMessage(params: {
    phone: string;
    sessionid: string;
    userMessage: string;
    botMessage: string;
    messageType: string;
}): Promise<void> {
    await supabase.from('chat_messages').insert({
        phone: params.phone,
        conversation_id: params.phone,
        user_message: params.userMessage,
        bot_message: params.botMessage,
        message_type: params.messageType,
        data: new Date().toLocaleDateString('pt-BR'),
        active: true,
    });
}

export async function upsertChat(phone: string, sessionId: string): Promise<void> {
    const { data: existing } = await supabase
        .from('chats')
        .select('id')
        .eq('phone', phone)
        .eq('app', 'itamoving')
        .maybeSingle();

    if (existing) {
        await supabase
            .from('chats')
            .update({ updated_at: new Date().toISOString() })
            .eq('phone', phone)
            .eq('app', 'itamoving');
    } else {
        await supabase.from('chats').insert({
            phone,
            conversation_id: sessionId,
            app: 'itamoving',
            updated_at: new Date().toISOString(),
        });
    }
}
