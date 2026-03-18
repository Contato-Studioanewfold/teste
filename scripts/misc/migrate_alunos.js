/**
 * Re-migration script for ALUNOS tab.
 * Legacy columns (confirmed):
 *   [0] Nome do(a) Aluno(a)
 *   [1] Etapa
 *   [2] Nome do Orientador
 *   [3] Link da Sessão
 *   [4] E-Mail
 *
 * New ALUNOS schema (Mother Sheet):
 *   A: ID
 *   B: Nome
 *   C: Etapa
 *   D: Email
 *   E: Telefone
 *   F: Status
 *   G: Orientador
 *   H: Link Sala (hidden in UI)
 *   I: Data Cadastro
 */
const { google } = require("googleapis");

const GOOGLE_SHEET_ID = process.env.GOOGLE_SHEET_ID;
const LEGACY_ALUNOS_SHEET_ID = "1sWEGw908NjEz7sLhdyq-BqlvqCIAxCrFr-m53FSeOXM";

let decodedKey;
try {
    decodedKey = Buffer.from(process.env.GOOGLE_SERVICE_ACCOUNT_KEY, 'base64').toString('utf-8');
    decodedKey = JSON.parse(decodedKey);
} catch (e) {
    console.error("Failed to decode GOOGLE_SERVICE_ACCOUNT_KEY");
    process.exit(1);
}

const auth = new google.auth.GoogleAuth({ credentials: decodedKey, scopes: ["https://www.googleapis.com/auth/spreadsheets"] });
const sheets = google.sheets({ version: "v4", auth });

function norm(v) { return (v || "").toString().trim(); }

async function remigrate() {
    console.log("Step 1: Fetching legacy students...");
    const legacy = await sheets.spreadsheets.values.get({ spreadsheetId: LEGACY_ALUNOS_SHEET_ID, range: "'ALUNOS'!A2:E" });
    const legacyRows = legacy.data.values || [];
    console.log(`Found ${legacyRows.length} legacy students.`);

    // Step 2: Clear existing ALUNOS data (keep header if any)
    console.log("Step 2: Clearing old wrong data from Mother Sheet ALUNOS tab...");
    try {
        await sheets.spreadsheets.values.clear({ spreadsheetId: GOOGLE_SHEET_ID, range: "'ALUNOS'!A:I" });
        console.log("Cleared.");
    } catch (e) {
        console.warn("Could not clear:", e.message);
    }

    // Step 3: Write header row
    await sheets.spreadsheets.values.update({
        spreadsheetId: GOOGLE_SHEET_ID,
        range: "'ALUNOS'!A1:I1",
        valueInputOption: "USER_ENTERED",
        requestBody: { values: [["ID", "Nome", "Etapa", "Email", "Telefone", "Status", "Orientador", "LinkSala", "DataCadastro"]] }
    });

    // Step 4: Map and insert correctly
    const now = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
    let id = 1;
    const newRows = legacyRows.map(r => {
        const nome = norm(r[0]);
        const etapa = norm(r[1]);
        const orientador = norm(r[2]);
        const linkSala = norm(r[3]).startsWith("http") ? norm(r[3]) : (norm(r[3]) ? "https://" + norm(r[3]) : "");
        const email = norm(r[4]).toLowerCase();
        return [
            String(id++).padStart(3, "0"), // A: ID
            nome,                           // B: Nome
            etapa,                          // C: Etapa
            email,                          // D: Email
            "",                             // E: Telefone (empty for now)
            "Ativo",                        // F: Status
            orientador,                     // G: Orientador
            linkSala,                       // H: LinkSala
            now                             // I: DataCadastro
        ];
    }).filter(r => r[1]); // must have name

    console.log(`Step 3: Inserting ${newRows.length} students with correct columns...`);
    await sheets.spreadsheets.values.append({
        spreadsheetId: GOOGLE_SHEET_ID,
        range: "'ALUNOS'!A:I",
        valueInputOption: "USER_ENTERED",
        requestBody: { values: newRows }
    });

    console.log("✅ Re-migration complete!");
    console.log("Sample:", newRows[0]);
}

remigrate().catch(console.error);
