import axios from 'axios';
import { config } from '../config.js';

const BASE = 'https://zernio.com/api/v1';

export async function sendZernioText(conversationId: string, text: string): Promise<void> {
    await axios.post(
        `${BASE}/inbox/conversations/${conversationId}/messages`,
        { message: text, accountId: config.zernio.accountId },
        {
            headers: {
                Authorization: `Bearer ${config.zernio.apiKey}`,
                'Content-Type': 'application/json',
            },
        },
    );
}
