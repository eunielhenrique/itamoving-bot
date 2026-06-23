import axios from 'axios';
import FormData from 'form-data';
import { config } from '../config.js';

const GRAPH = 'https://graph.facebook.com/v20.0';

function authHeaders() {
    return { Authorization: `Bearer ${config.meta.accessToken}` };
}

export async function sendText(to: string, text: string): Promise<void> {
    await axios.post(
        `${GRAPH}/${config.meta.phoneNumberId}/messages`,
        {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to,
            type: 'text',
            text: { preview_url: false, body: text },
        },
        { headers: { ...authHeaders(), 'Content-Type': 'application/json' } },
    );
}

export async function sendAudio(to: string, base64Audio: string): Promise<void> {
    const mediaId = await uploadMedia(base64Audio, 'audio/ogg; codecs=opus', 'voice.ogg');
    await axios.post(
        `${GRAPH}/${config.meta.phoneNumberId}/messages`,
        {
            messaging_product: 'whatsapp',
            to,
            type: 'audio',
            audio: { id: mediaId },
        },
        { headers: { ...authHeaders(), 'Content-Type': 'application/json' } },
    );
}

async function uploadMedia(base64: string, mimeType: string, filename: string): Promise<string> {
    const buffer = Buffer.from(base64, 'base64');
    const form = new FormData();
    form.append('file', buffer, { filename, contentType: mimeType });
    form.append('type', mimeType);
    form.append('messaging_product', 'whatsapp');

    const { data } = await axios.post(`${GRAPH}/${config.meta.phoneNumberId}/media`, form, {
        headers: { ...form.getHeaders(), ...authHeaders() },
    });
    return data.id as string;
}

export async function getMediaBase64(mediaId: string): Promise<{ base64: string; mimeType: string }> {
    const { data: info } = await axios.get(`${GRAPH}/${mediaId}`, { headers: authHeaders() });
    const url: string = info.url as string;
    const mimeType: string = (info.mime_type as string) ?? 'application/octet-stream';

    const { data: bytes } = await axios.get<ArrayBuffer>(url, {
        headers: authHeaders(),
        responseType: 'arraybuffer',
    });
    return { base64: Buffer.from(bytes).toString('base64'), mimeType };
}
