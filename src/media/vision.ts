import OpenAI from 'openai';
import { config } from '../config.js';

const openai = new OpenAI({ apiKey: config.openai.apiKey });

export async function describeImage(base64Image: string, caption = ''): Promise<string> {
    const response = await openai.chat.completions.create({
        model: config.openai.modelVision,
        messages: [
            {
                role: 'user',
                content: [
                    {
                        type: 'image_url',
                        image_url: { url: `data:image/jpeg;base64,${base64Image}` },
                    },
                    {
                        type: 'text',
                        text: 'Diga o conteudo da imagem de forma concisa, apenas o que consta na imagem.',
                    },
                ],
            },
        ],
        max_tokens: 300,
    });

    const description = response.choices[0]?.message?.content ?? '';
    return caption ? `${caption}\nFoto Enviada: ${description}` : description;
}
