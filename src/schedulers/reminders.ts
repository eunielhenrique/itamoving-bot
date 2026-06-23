import cron from 'node-cron';
import { sendText } from '../clients/meta.js';

interface SheetRow {
    'Data Agendada': string;
    'Servicos': string;
    'Nome Pet': string;
    'Horario': string;
    'Telefone': string;
}

async function fetchTomorrowAppointments(): Promise<SheetRow[]> {
    const json = process.env.GOOGLE_SERVICE_ACCOUNT_JSON ?? '{}';
    const spreadsheetId = process.env.GOOGLE_SHEETS_ID ?? '';
    if (!spreadsheetId || json === '{}') return [];

    const { google } = await import('googleapis');
    const auth = new google.auth.GoogleAuth({
        credentials: JSON.parse(json),
        scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
    });
    const sheets = google.sheets({ version: 'v4', auth });

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = tomorrow.toLocaleDateString('pt-BR');

    const { data } = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range: 'Servicos!A:Z',
    });

    const [header, ...rows] = data.values ?? [];
    if (!header) return [];

    return rows
        .map((row: string[]) =>
            Object.fromEntries(header.map((h: string, i: number) => [h, row[i] ?? ''])) as unknown as SheetRow,
        )
        .filter((r) => r['Data Agendada'] === tomorrowStr);
}

function buildReminderText(row: SheetRow): string {
    return `Passando para lembrar que voce tem um agendamento amanha as ${row['Horario']} (${row['Servicos']}).`;
}

function sleep(ms: number) {
    return new Promise((r) => setTimeout(r, ms));
}

async function sendReminders(): Promise<void> {
    const appointments = await fetchTomorrowAppointments();
    for (const apt of appointments) {
        const phone = `55${apt['Telefone']}`;
        await sendText(phone, buildReminderText(apt));
        await sleep(2000);
    }
    console.log(`[Reminders] Enviados: ${appointments.length}`);
}

export function startReminderScheduler(): void {
    cron.schedule('0 7 * * *', sendReminders, { timezone: 'America/Sao_Paulo' });
    console.log('[Reminders] Scheduler iniciado (diario 07:00 BRT)');
}
