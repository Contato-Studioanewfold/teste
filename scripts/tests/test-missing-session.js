require('dotenv').config({ path: '.env.local' });
const { google } = require('googleapis');

const credentials = JSON.parse(Buffer.from(process.env.GOOGLE_SERVICE_ACCOUNT_KEY, 'base64').toString('utf8'));
const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
});
const sheets = google.sheets({ version: 'v4', auth });

async function run() {
    console.log("Checking CONTROLE DE SESSÕES...");
    const ctrlRes = await sheets.spreadsheets.values.get({
        spreadsheetId: process.env.GOOGLE_SHEET_ID,
        range: "'CONTROLE DE SESSÕES'!A2:H",
        valueRenderOption: "UNFORMATTED_VALUE"
    });
    const ctrlRows = ctrlRes.data.values || [];
    
    let found = [];
    ctrlRows.forEach((r, idx) => {
        const name = String(r[1]||"").trim().toUpperCase();
        if (name === "SOFIA LEMOS" && String(r[2]||"").trim().toUpperCase().includes("DIEGO CORREA MACIEL")) {
             // Try to match both "DIEGO MACIEL" and full name "DIEGO CORREA MACIEL"
             found.push({ row: idx + 2, data: r });
        }
    });

    // Check with just "DIEGO"
    if (found.length === 0) {
        ctrlRows.forEach((r, idx) => {
            const name = String(r[1]||"").trim().toUpperCase();
            if (name === "SOFIA LEMOS" && String(r[2]||"").trim().toUpperCase().includes("DIEGO")) {
                 found.push({ row: idx + 2, data: r });
            }
        });
    }
    
    console.log("Found sessions for SOFIA LEMOS and DIEGO:");
    console.log(JSON.stringify(found, null, 2));


    console.log("\nChecking ALUNOS service type...");
    const res = await sheets.spreadsheets.values.get({
        spreadsheetId: process.env.GOOGLE_SHEET_ID,
        range: "ALUNOS!A2:J"
    });
    
    const alunoRow = (res.data.values || []).find(r => String(r[1]||"").trim().toUpperCase() === "SOFIA LEMOS");
    console.log("ALUNOS row for SOFIA LEMOS:", alunoRow);
}
run();
