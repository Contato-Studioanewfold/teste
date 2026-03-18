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
    const flowAlunos = (res.data.values || []).filter(r => !r[9] || String(r[9]).trim().toUpperCase() === "BS FLOW");
    const flowSet = new Set(flowAlunos.map(r => String(r[1]).trim().toUpperCase()));
    
    const ctrlRes = await sheets.spreadsheets.values.get({
        spreadsheetId: process.env.GOOGLE_SHEET_ID,
        range: "'CONTROLE DE SESSÕES'!A2:H"
    });
    const ctrlRows = ctrlRes.data.values || [];
    
    let total = 0, realizadas = 0, fbEnviados = 0;
    
    ctrlRows.forEach(r => {
        if (!r[1] || !flowSet.has(String(r[1]).trim().toUpperCase())) return;
        total++;
        if (String(r[5]).trim() === "Realizada") realizadas++;
        if (String(r[7]).trim()) fbEnviados++;
    });
    console.log(`REALITY CHECK: Total: ${total}, Realizadas: ${realizadas}, FB Enviados: ${fbEnviados}`);
}
run();
