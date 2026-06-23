import { randomUUID } from 'crypto';
import { getClientByPhone, createClient_, type ClientData } from '../clients/supabase.js';

export async function getOrCreateSession(phone: string): Promise<ClientData> {
    const existing = await getClientByPhone(phone);
    if (existing?.sessionid) return existing;

    const sessionid = randomUUID();
    return createClient_(phone, sessionid);
}
