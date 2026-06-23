import { updateClientData } from '../../clients/supabase.js';

export async function saveClientInfo(sessionid: string, fields: {
    nome?: string;
    email?: string;
    nome_pet?: string;
    porte_pet?: string;
    raca_pet?: string;
}): Promise<string> {
    const clean = Object.fromEntries(
        Object.entries(fields).filter(([, v]) => v !== undefined && v !== ''),
    );

    if (!Object.keys(clean).length) return 'Nenhuma informacao para salvar.';

    await updateClientData(sessionid, clean);
    return `Informacoes salvas: ${Object.keys(clean).join(', ')}`;
}
