function env(name: string): string {
    const value = process.env[name];
    if (!value) throw new Error(`Missing env: ${name}`);
    return value;
}

function optional(name: string, fallback = ''): string {
    return process.env[name] ?? fallback;
}

export const config = {
    port: parseInt(optional('PORT', '3000')),

    supabase: {
        url: env('SUPABASE_URL'),
        serviceKey: env('SUPABASE_SERVICE_KEY'),
    },

    redis: {
        url: env('REDIS_URL'),
    },

    openai: {
        apiKey: env('OPENAI_API_KEY'),
        model: 'gpt-4.1',
        modelVision: 'gpt-4o-mini',
    },

    groq: {
        apiKey: env('GROQ_API_KEY'),
    },

    elevenlabs: {
        apiKey: env('ELEVENLABS_API_KEY'),
        voiceId: optional('ELEVENLABS_VOICE_ID', '9BWtsMINqrJLrRacOk9x'),
    },

    meta: {
        phoneNumberId: env('META_PHONE_NUMBER_ID'),
        wabaId: optional('META_WABA_ID', ''),
        accessToken: env('META_ACCESS_TOKEN'),
        verifyToken: optional('META_WEBHOOK_VERIFY_TOKEN', 'itamoving'),
    },

    humanAgentPhone: optional('HUMAN_AGENT_PHONE', ''),

    // Números autorizados (ex: "5511999991111,5511999992222"). Vazio = todos.
    allowedPhones: optional('ALLOWED_PHONES', '').split(',').map(s => s.trim()).filter(Boolean),

    googleSheetsId: optional('GOOGLE_SHEETS_ID', ''),
    googleServiceAccount: optional('GOOGLE_SERVICE_ACCOUNT_JSON', '{}'),

    zernio: {
        apiKey: optional('ZERNIO_API_KEY', ''),
        accountId: optional('ZERNIO_ACCOUNT_ID', ''),
    },
} as const;
