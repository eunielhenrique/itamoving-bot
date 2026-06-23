import { sendText, sendAudio } from '../clients/meta.js';
import { splitMessage } from './splitter.js';
import { textToSpeech } from '../media/tts.js';

const CHAR_THRESHOLD = 90;

function sleep(ms: number): Promise<void> {
    return new Promise((r) => setTimeout(r, ms));
}

export async function sendResponse(remoteJid: string, text: string, asAudio = false): Promise<void> {
    if (asAudio) {
        const base64 = await textToSpeech(text);
        await sendAudio(remoteJid, base64);
        return;
    }

    if (text.length <= CHAR_THRESHOLD) {
        await sendText(remoteJid, text);
        return;
    }

    const parts = await splitMessage(text);

    for (const part of parts) {
        await sendText(remoteJid, part);
        await sleep(1000);
    }
}
