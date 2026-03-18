import { db } from "./firebase-admin";
import admin from "firebase-admin";
import { getFinancialMonth, getFinancialMonthKey } from "./formatters";

/**
 * Recalculate payments based on all "Realizada" sessions.
 * Lookup chain: session.aluno → alunos.categoria → tarifas.valor
 * This is the single source of truth for payment calculation.
 */
export async function recalcPayments() {
    console.log("[RECALC] Starting full recalculation...");

    // 1. Get Tariffs by categoria
    const tariffsSnap = await db.collection("tarifas").get();
    const tariffMap = new Map();
    tariffsSnap.forEach(doc => tariffMap.set(doc.id, doc.data().valor || 0));

    // 2. Get Alunos → build map aluno name → categoria
    const alunosSnap = await db.collection("alunos").get();
    const alunoCatMap = new Map();
    alunosSnap.forEach(doc => {
        const d = doc.data();
        const nome = d.nome?.toUpperCase();
        if (nome && d.categoria) alunoCatMap.set(nome, d.categoria.toUpperCase());
    });

    // 3. Get All 'Realizada' Sessions
    const sessionsSnap = await db.collection("sessoes").where("status", "==", "Realizada").get();
    const agg = new Map();

    sessionsSnap.forEach(doc => {
        const data = doc.data();
        const orient = data.orientador?.toUpperCase();
        // const aluno = data.aluno?.toUpperCase(); // not needed if we look up tarif by orientador
        const ts = data.dataHora?.toDate();
        if (!orient || !ts) return;

        const mesKey = getFinancialMonthKey(ts);
        const mesLabel = getFinancialMonth(ts);

        const key = `${mesKey}||${orient}`;
        if (!agg.has(key)) {
            agg.set(key, { mes: mesLabel, orientador: orient, nSessoes: 0, nSessoesNaoRemuneradas: 0, total: 0 });
        }

        const it = agg.get(key);

        if (data.remunerada === false) {
            it.nSessoesNaoRemuneradas += 1;
        } else {
            it.nSessoes += 1;
            // Lookup: orientador → tarifa
            const valorSessao = tariffMap.get(orient) || 0;
            it.total += valorSessao;
        }
    });

    // 4. Update 'pagamentos' collection
    const currentPagSnap = await db.collection("pagamentos").get();
    const existingMap = new Map();
    currentPagSnap.forEach(doc => {
        const d = doc.data();
        const key = `${d.mes}||${d.orientador}`;
        const prev = existingMap.get(key);
        // Preserve 'Pago' if multiple docs exist (this acts as a safety against duplicates)
        const isPago = d.status === "Pago" || (prev && prev.status === "Pago");
        existingMap.set(key, { id: doc.id, status: isPago ? "Pago" : d.status });
    });

    const batch = db.batch();
    let count = 0;

    // 1. Delete documents that are no longer in agg (dropped to 0 sessions)
    existingMap.forEach((val, lookup) => {
        if (!agg.has(lookup)) {
            batch.delete(db.collection("pagamentos").doc(val.id));
            count++;
        }
    });

    // 2. Set/Update documents that are in agg
    agg.forEach((it) => {
        const lookup = `${it.mes}||${it.orientador}`;
        const prev = existingMap.get(lookup);
        const docId = prev ? prev.id : `${it.mes.replace("/", "-")}--${it.orientador}`.replace(/\s+/g, "_");
        const status = (prev && prev.status === "Pago") ? "Pago" : "Pendente";

        batch.set(db.collection("pagamentos").doc(docId), {
            mes: it.mes,
            orientador: it.orientador,
            nSessoes: it.nSessoes,
            nSessoesNaoRemuneradas: it.nSessoesNaoRemuneradas,
            valor: Math.round(it.total * 100) / 100,
            status: status,
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });
        count++;
    });

    if (count > 0) {
        await batch.commit();
    }
    console.log(`[RECALC] Done: ${count} payment operations performed.`);
    return count;
}
