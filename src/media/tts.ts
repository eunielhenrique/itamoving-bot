import axios from 'axios';
import { config } from '../config.js';

export async function textToSpeech(text: string): Promise<string> {
    const clean = text
        .replace(/\n/g, '')
        .replace(
            /[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu,
            '',
        );

    const { data } = await axios.post(
        `https://api.elevenlabs.io/v1/text-to-speech/${config.elevenlabs.voiceId}`,
        {
            text: clean,
            model_id: 'eleven_multilingual_v2',
            voice_settings: { stability: 0.5, similarity_boost: 0.8, style: 0.0, use_speaker_boost: true },
        },
        {
            headers: {
                'xi-api-key': config.elevenlabs.apiKey,
                'Content-Type': 'application/json',
            },
            responseType: 'arraybuffer',
        },
    );

    return Buffer.from(data).toString('base64');
}
