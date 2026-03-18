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
    
    // EXCLUSION logic instead of INCLUSION logic
    const excludedAlunos = (res.data.values || []).filter(r => {
        const servico = String(r[9]||"").trim().toUpperCase();
        return servico === "BS CLASSIC" || servico === "BS CONSULT";
    });
    const excludedSet = new Set(excludedAlunos.map(r => String(r[1]).trim().toUpperCase()));
    
    const ctrlRes = await sheets.spreadsheets.values.get({
        spreadsheetId: process.env.GOOGLE_SHEET_ID,
        range: "'CONTROLE DE SESSÕES'!A2:H",
        valueRenderOption: "UNFORMATTED_VALUE"
    });
    const ctrlRows = ctrlRes.data.values || [];
    
    let total = 0, realizadas = 0, fbEnviados = 0;
    
    ctrlRows.forEach(r => {
        const name = String(r[1]||"").trim().toUpperCase();
        if (!name || excludedSet.has(name)) return;
        
        total++;
        if (String(r[5]||"").trim() === "Realizada") realizadas++;
        if (r[7]) fbEnviados++; // truthy if there is any data (like FALSE)
    });
    console.log(`NEW REALITY CHECK: Total: ${total}, Realizadas: ${realizadas}, FB Enviados: ${fbEnviados}`);
}
run();
