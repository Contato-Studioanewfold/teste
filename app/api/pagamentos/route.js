export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/firebase-admin";
import admin from "firebase-admin";
import { getFinancialMonth, getFinancialMonthKey, parseCurrency } from "@/lib/formatters";
import { recalcPayments } from "@/lib/recalc-payments";

export async function GET() {
    try {
        const session = await getServerSession(authOptions);
        if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });

        const effectiveEmail = (session.user.impersonating?.email || session.user.email).toLowerCase();
        const isOrientador = session.user.role === "orientador" || !!session.user.impersonating;

        // Get orientName
        let orientName = null;
        const userDoc = await db.collection("users").doc(effectiveEmail).get();
        if (userDoc.exists) orientName = userDoc.data().name?.toUpperCase();

        // 1. Fetch Pagamentos detalles (Left Table)
        let pagQuery = db.collection("pagamentos");
        if (isOrientador && orientName) {
            pagQuery = pagQuery.where("orientador", "==", orientName);
        }
        const snap = await pagQuery.get();
        const detalhes = [];
        const monthAgg = new Map(); // For resumoMensal

        snap.forEach(doc => {
            const d = doc.data();
            detalhes.push({
                id: doc.id,
                mes: d.mes,
                orientador: d.orientador,
                nSessoes: d.nSessoes || 0,
                nSessoesNaoRemuneradas: d.nSessoesNaoRemuneradas || 0,
                total: d.valor || 0,
                status: d.status || "Pendente"
            });

            // Aggregate for resumoMensal (Coord only usually, but let's calculate)
            const m = d.mes;
            if (!monthAgg.has(m)) monthAgg.set(m, { total: 0, allPaid: true });
            const it = monthAgg.get(m);
            if (d.status !== "Pago") {
                it.allPaid = false;
                it.total += d.valor || 0;
            }
        });

        // 2. Build resumoMensal
        const resumoMensal = [];
        monthAgg.forEach((val, mes) => {
            resumoMensal.push({
                mes,
                total: Math.round(val.total * 100) / 100,
                status: val.allPaid ? "Pago" : "Pendente"
            });
        });

        // Sort
        detalhes.sort((a, b) => {
            const ka = getFinancialMonthKey(a.mes);
            const kb = getFinancialMonthKey(b.mes);
            if (ka !== kb) return kb.localeCompare(ka);
            return a.orientador.localeCompare(b.orientador);
        });

        resumoMensal.sort((a, b) => getFinancialMonthKey(b.mes).localeCompare(getFinancialMonthKey(a.mes)));

        return NextResponse.json({ detalhes, resumoMensal });
    } catch (e) {
        console.error("[API PAGAMENTOS GET] Error:", e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

export async function PUT(request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || session.user.role !== "coord" || !!session.user.impersonating) {
            return NextResponse.json({ error: "Não autorizado" }, { status: 403 });
        }

        const payload = await request.json();

        // Mode 1: Update status of a single payment
        if (payload.mes && payload.orientador && payload.status) {
            const { mes, orientador, status } = payload;
            const q = await db.collection("pagamentos")
                .where("mes", "==", mes)
                .where("orientador", "==", orientador.toUpperCase())
                .limit(1).get();

            if (q.empty) return NextResponse.json({ ok: false, msg: "Pagamento não encontrado" });

            await q.docs[0].ref.update({ status, updatedAt: admin.firestore.FieldValue.serverTimestamp() });

            // Invalidate caches so overview updates instantly
            const { apiCache } = require("@/lib/cache");
            apiCache.invalidateMany(["pagamentos", "overview"]);

            return NextResponse.json({ ok: true });
        }

        // Mode 2: Full recalculation (uses shared utility with correct tariff lookup)
        if (payload.recalcular) {
            const count = await recalcPayments();
            const { apiCache } = require("@/lib/cache");
            apiCache.invalidateMany(["pagamentos", "overview"]);

            return NextResponse.json({
                ok: true,
                msg: `RECALCULADO: ${count} grupos de pagamento atualizados.`
            });
        }

        return NextResponse.json({ error: "Payload inválido" }, { status: 400 });
    } catch (e) {
        console.error("[API PAGAMENTOS PUT] Error:", e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

