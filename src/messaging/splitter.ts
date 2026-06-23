import OpenAI from 'openai';
import { config } from '../config.js';

const openai = new OpenAI({ apiKey: config.openai.apiKey });

export async function splitMessage(text: string): Promise<string[]> {
    const response = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
            {
                role: 'system',
                content: 'Divida a mensagem em partes naturais para WhatsApp. Retorne JSON com a chave "messages" (array de strings). Respeite frases completas. Retorne SOMENTE o JSON.',
            },
            { role: 'user', content: text },
        ],
        response_format: { type: 'json_object' },
    });

    try {
        const parsed = JSON.parse(response.choices[0]?.message?.content ?? '{}');
        const messages: string[] = parsed.messages ?? [];
        return messages.filter((m) => m.trim());
    } catch {
        return [text];
    }
}
