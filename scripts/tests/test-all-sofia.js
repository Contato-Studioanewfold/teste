require('dotenv').config({ path: '.env.local' });
const { google } = require('googleapis');
const { fmtDate } = require('./lib/sheets');

const credentials = JSON.parse(Buffer.from(process.env.GOOGLE_SERVICE_ACCOUNT_KEY, 'base64').toString('utf8'));
const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
});
const sheets = google.sheets({ version: 'v4', auth });

async function run() {
    const res = await sheets.spreadsheets.values.get({
        spreadsheetId: process.env.GOOGLE_SHEET_ID,
        range: "'CONTROLE DE SESSÕES'!A2:H",
        valueRenderOption: "UNFORMATTED_VALUE"
    });
    
    // Look for any session on 12/02 at 10h
    // 12/02/2026 at 10:00 -> we can convert the raw date
    const rows = res.data.values || [];
    const found = rows.filter(r => String(r[1]||"").trim().toUpperCase() === "SOFIA LEMOS");

    console.log("All sessions for Sofia Lemos:");
    found.forEach(r => {
        console.log(`SessaoN: ${r[3]} | Orientador: ${r[2]} | Formatted Date: ${fmtDate(r[4])} | Status: ${r[5]}`);
    });
}
run();
