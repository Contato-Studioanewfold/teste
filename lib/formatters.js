/**
 * Centralized formatting and date utilities.
 * Handles Brasília (-03:00) timezone for consistent display on Vercel.
 */

const TZ = "America/Sao_Paulo";

/** 
 * Format a Firestore Timestamp or JS Date to DD/MM/YYYY HH:mm (Brasília).
 */
export function fmtDate(ts) {
    if (!ts) return "—";
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    if (isNaN(d.getTime())) return "—";

    const parts = new Intl.DateTimeFormat("pt-BR", {
        timeZone: TZ,
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
    }).formatToParts(d);

    const p = {};
    parts.forEach(({ type, value }) => p[type] = value);
    return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
}

/**
 * Format only the date part: DD/MM/YYYY (Brasília).
 */
export function fmtDateOnly(ts) {
    if (!ts) return "—";
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    if (isNaN(d.getTime())) return "—";
    const parts = new Intl.DateTimeFormat("pt-BR", {
        timeZone: TZ,
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
    }).formatToParts(d);

    const p = {};
    parts.forEach(({ type, value }) => p[type] = value);
    return `${p.day}/${p.month}/${p.year}`;
}

/**
 * Parses a "DD/MM/YYYY HH:mm" string assuming Brasília time (-03:00).
 * Mandatory to avoid UTC shifts when server is in UTC (Vercel).
 */
export function parseLocal(str) {
    if (!str) return null;
    const m = str.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/);
    if (!m) return null;
    const [, dd, mm, yyyy, hh, min] = m;
    const iso = `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}T${(hh || '00').padStart(2, '0')}:${(min || '00').padStart(2, '0')}:00-03:00`;
    const d = new Date(iso);
    return isNaN(d.getTime()) ? null : d;
}

/**
 * Get raw milliseconds for reliable sorting.
 */
export function rawTs(ts) {
    if (!ts) return 0;
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    return isNaN(d.getTime()) ? 0 : d.getTime();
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

    // Rollback rule based on Brasília day, not UTC
    const day = parseInt(new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit" }).format(d));
    const month = parseInt(new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", month: "2-digit" }).format(d));
    const year = parseInt(new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", year: "numeric" }).format(d));

    let financialMonth = month;
    let financialYear = year;

    if (day < 10) {
        financialMonth -= 1;
        if (financialMonth < 0) {
            financialMonth = 12; // pt-BR 1-indexed adjustment below
            financialYear -= 1;
        }
    }
    return `${financialYear}-${String(financialMonth).padStart(2, "0")}`;
}

/** Get Mês Financeiro (e.g. "03/2026") based on 10th-of-month rollover */
export function getFinancialMonth(v) {
    const k = getFinancialMonthKey(v);
    if (!k) return "";
    const [y, m] = k.split("-");
    return `${m}/${y}`;
}

/** Helper: format date from serial or ISO to dd/MM/yyyy HH:mm */
// fmtDate is already defined at the top


/** Helper: format date to MM/YYYY */
export function fmtMonth(v) {
    if (!v) return "";
    const str = fmtDateOnly(v); // DD/MM/YYYY
    if (!str || str === "—") return "";
    const parts = str.split("/");
    return `${parts[1]}/${parts[2]}`;
}
/** Helper: format phone to E.164 (+55...) */
export function formatPhone(v) {
    if (!v) return "";
    const original = String(v).trim();
    let clean = original.replace(/\D/g, "");
    if (!clean) return original;

    if (original.startsWith("+")) return "+" + clean;

    // Strip leading 0 for Brazilian numbers
    if (clean.startsWith("0") && clean.length > 10) {
        clean = clean.substring(1);
    }

    if (clean.length === 10 || clean.length === 11) {
        return "+55" + clean;
    }

    if (clean.length >= 12 && clean.startsWith("55")) {
        return "+" + clean;
    }

    return original;
}
// trigger deploy
