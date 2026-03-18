require('dotenv').config({ path: '.env.local' });
const { google } = require('googleapis');

const credentials = JSON.parse(Buffer.from(process.env.GOOGLE_SERVICE_ACCOUNT_KEY, 'base64').toString('utf8'));
const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
});
const sheets = google.sheets({ version: 'v4', auth });

async function run() {
    const res = await sheets.spreadsheets.values.get({
        spreadsheetId: process.env.GOOGLE_SHEET_ID,
        range: "'CONTROLE DE SESSÕES'!A1:H"
    });
    const rows = res.data.values || [];
    console.log("Headers:", rows[0]);
    
    // just map statuses
    const statuses = rows.slice(1).map(r => r[5]);
    const counts = {};
    for (const s of statuses) {
        const key = String(s).trim();
        counts[key] = (counts[key] || 0) + 1;
    }
    console.log("Statuses:", counts);
}
run();
