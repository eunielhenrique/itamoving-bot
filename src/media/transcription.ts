import axios from 'axios';
import FormData from 'form-data';
import { config } from '../config.js';

export async function transcribeAudio(base64Audio: string, mimeType = 'audio/ogg'): Promise<string> {
    const buffer = Buffer.from(base64Audio, 'base64');
    const form = new FormData();
    form.append('file', buffer, { filename: 'audio.ogg', contentType: mimeType });
    form.append('model', 'whisper-large-v3');
    form.append('language', 'pt');
    form.append('response_format', 'text');

    const { data } = await axios.post('https://api.groq.com/openai/v1/audio/transcriptions', form, {
        headers: {
            Authorization: `Bearer ${config.groq.apiKey}`,
            ...form.getHeaders(),
        },
    });

    return typeof data === 'string' ? data : data.text ?? '';
}
