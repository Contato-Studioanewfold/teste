const { toDate, fmtDate } = require('./lib/sheets');

const rawDates = [
  46078.66666666667, // from row 53 (session 1)
  46093.75,          // from row 89 (session 2)
  46107.75           // from row 120 (session 3)
];

console.log("Session Dates parsing check:");
rawDates.forEach((raw, i) => {
    const d = toDate(raw);
    const f = fmtDate(raw);
    console.log(`Sessao ${i+1}: Raw=${raw} -> JS Date=${d?.toISOString()} -> Formatted=${f}`);
});
