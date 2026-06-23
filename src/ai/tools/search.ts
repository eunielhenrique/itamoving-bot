import OpenAI from 'openai';
import { supabase } from '../../clients/supabase.js';
import { config } from '../../config.js';

const openai = new OpenAI({ apiKey: config.openai.apiKey });

async function embed(text: string): Promise<number[]> {
    const { data } = await openai.embeddings.create({
        model: 'text-embedding-3-small',
        input: text,
    });
    return data[0].embedding;
}

export async function searchDocuments(query: string): Promise<string> {
    const embedding = await embed(query);

    const { data, error } = await supabase.rpc('match_documents', {
        query_embedding: embedding,
        match_count: 5,
        filter: {},
    });

    if (error || !data?.length) return 'Nenhuma informacao encontrada na base de conhecimento.';

    return (data as { content: string }[])
        .map((d) => d.content)
        .join('\n\n---\n\n');
}
