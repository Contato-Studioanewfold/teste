import { google } from "googleapis";
import { getAuth } from "./google-auth.js";

let sheetsClient = null;

/** Get Sheets API instance. */
export function getSheets() {
    if (!sheetsClient) {
        sheetsClient = google.sheets({ version: "v4", auth: getAuth() });
    }
    return sheetsClient;
}

const SHEET_ID = () => process.env.GOOGLE_SHEET_ID;

// Simple in-memory cache for reads to avoid quota errors
const CACHE = new Map();
const CACHE_TTL_MS = 60000; // 60 seconds

async function cachedRead(spreadsheetId, range) {
    const key = `${spreadsheetId}|${range}`;
    const now = Date.now();

    if (CACHE.has(key)) {
        const { timestamp, data } = CACHE.get(key);
        if (now - timestamp < CACHE_TTL_MS) {
            return data;
        }
    }

    const res = await getSheets().spreadsheets.values.get({
        spreadsheetId,
        range,
        valueRenderOption: "UNFORMATTED_VALUE",
    });

    const data = res.data.values || [];
    CACHE.set(key, { timestamp: now, data });
    return data;
}

/** Clear the in-memory cache manually. */
export function clearCache() {
    CACHE.clear();
}

/** Read a range from the main spreadsheet. */
export async function readSheet(range) {
    return cachedRead(SHEET_ID(), range);
}

/** Write values to a range. */
export async function writeSheet(range, values) {
    await getSheets().spreadsheets.values.update({
        spreadsheetId: SHEET_ID(),
        range,
        valueInputOption: "RAW",
        requestBody: { values },
    });
    CACHE.clear(); // invalidate cache
}

/** Append a row to a sheet. */
export async function appendSheet(range, values) {
    await getSheets().spreadsheets.values.append({
        spreadsheetId: SHEET_ID(),
        range,
        valueInputOption: "RAW",
        insertDataOption: "INSERT_ROWS",
        requestBody: { values },
    });
    CACHE.clear(); // invalidate cache
}

/** Ensure a tab (sheet) exists in the spreadsheet; create it if missing. */
export async function ensureTab(tabName) {
    try {
        const meta = await getSheets().spreadsheets.get({ spreadsheetId: SHEET_ID() });
        const exists = meta.data.sheets?.some(s => s.properties?.title === tabName);
        if (!exists) {
            await getSheets().spreadsheets.batchUpdate({
                spreadsheetId: SHEET_ID(),
                requestBody: { requests: [{ addSheet: { properties: { title: tabName } } }] },
            });
        }
    } catch (e) {
        console.warn(`ensureTab(${tabName}) failed:`, e.message);
    }
}

/** Read a range from a child spreadsheet by its ID. */
export async function readChildSheet(childId, range) {
    return cachedRead(childId, range);
}

/** Helper: normalize string */
export function norm(v) {
    return String(v ?? "").trim();
}

/** Helper: parse localized currency to float */
export function parseCurrency(v) {
    if (typeof v === "number") return v;
    if (!v) return 0;
    const clean = String(v).replace(/[^0-9,-]+/g, "").replace(",", ".");
    return Number(clean) || 0;
}

/** Helper: convert anything (serial, BR string, ISO) to a JS Date */
export function toDate(v) {
    if (!v) return null;
    if (v instanceof Date) return isNaN(v.getTime()) ? null : v;

    let d = null;
    const numV = Number(v);

    // 1) Google Sheets Serial (e.g. 46076.7)
    if (!isNaN(numV) && numV > 40000 && !String(v).includes("/") && !String(v).includes("-")) {
        d = new Date(Math.round((numV - 25569) * 86400 * 1000));
    }
    // 2) Brazilian DD/MM/YYYY
    else if (String(v).includes("/")) {
        const m = String(v).match(/(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
        if (m) {
            const [, dd, mm, yyyy, hh, min, ss] = m;
            // Use UTC to be consistent with serials
            d = new Date(Date.UTC(Number(yyyy), Number(mm) - 1, Number(dd), Number(hh || 0), Number(min || 0), Number(ss || 0)));
        }
    }

    // 3) Fallback to native (ISO etc)
    if (!d || isNaN(d.getTime())) {
        d = new Date(v);
    }
    return (d && !isNaN(d.getTime())) ? d : null;
}

/** Get Mês Financeiro Tag (e.g. "2026-02") based on 10th-of-month rollover - used for sorting */
export function getFinancialMonthKey(v) {
    if (!v) return "";

    // If it's already a key (YYYY-MM), return it
    if (typeof v === "string" && v.match(/^\d{4}-\d{2}$/)) return v;

    // If it's a label (MM/YYYY), convert to key directly without rolling back
    if (typeof v === "string" && v.match(/^\d{2}\/\d{4}$/)) {
        const [m, y] = v.split("/");
        return `${y}-${m}`;
    }

    const d = toDate(v);
    if (!d) return "";
    let year = d.getUTCFullYear();
    let month = d.getUTCMonth();
    // ROLLBACK RULE:
    // If it's before the 10th, it belongs to the PREVIOUS month's competence
    if (d.getUTCDate() < 10) {
        month -= 1;
        if (month < 0) {
            month = 11;
            year -= 1;
        }
    }
    return `${year}-${String(month + 1).padStart(2, "0")}`;
}

/** Get Mês Financeiro (e.g. "03/2026") based on 10th-of-month rollover */
export function getFinancialMonth(v) {
    const k = getFinancialMonthKey(v);
    if (!k) return "";
    const [y, m] = k.split("-");
    return `${m}/${y}`;
}

/** Helper: format date from serial or ISO to dd/MM/yyyy HH:mm */
export function fmtDate(v) {
    const d = toDate(v);
    if (!d) return norm(v);

    const dd = String(d.getUTCDate()).padStart(2, "0");
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
    const yyyy = d.getUTCFullYear();
    const hh = String(d.getUTCHours()).padStart(2, "0");
    const min = String(d.getUTCMinutes()).padStart(2, "0");
    return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

/** Helper: format date to MM/YYYY */
export function fmtMonth(v) {
    const d = toDate(v);
    if (!d) return norm(v);
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
    const yyyy = d.getUTCFullYear();
    return `${mm}/${yyyy}`;
}
