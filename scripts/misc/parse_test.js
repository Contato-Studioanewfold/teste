function parseCurrency(val) {
    if (typeof val === "number") return val;
    if (!val) return 0;
    const s = String(val).replace(/[^0-9,-]+/g,"").replace(",", ".");
    return Number(s) || 0;
}
console.log(parseCurrency("R$ 150,00"));
console.log(parseCurrency("150"));
console.log(parseCurrency("0,00"));
