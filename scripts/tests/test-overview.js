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
        range: "ALUNOS!A2:J"
    });
    const rows = res.data.values || [];
    console.log("Total Alunos rows:", rows.length);
    const flowAlunos = rows.filter(r => !r[9] || String(r[9]).trim().toUpperCase() === "BS FLOW");
    console.log("Flow Alunos:", flowAlunos.length);
    
    const ctrlRes = await sheets.spreadsheets.values.get({
        spreadsheetId: process.env.GOOGLE_SHEET_ID,
        range: "'CONTROLE DE SESSÕES'!A2:H"
    });
    const ctrlRows = ctrlRes.data.values || [];
    console.log("Total Sessoes:", ctrlRows.length);
    let flowCount = 0;
    const flowSet = new Set(flowAlunos.map(r => String(r[1]).trim().toUpperCase()));
    ctrlRows.forEach(r => {
        if (r[1] && flowSet.has(String(r[1]).trim().toUpperCase())) flowCount++;
    });
    console.log("Sessoes from Flow Alunos:", flowCount);
}
run();
