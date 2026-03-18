import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/firebase-admin";
import admin from "firebase-admin";
import { recalcPayments } from "@/lib/recalc-payments";

export const dynamic = "force-dynamic";

export async function GET() {
    try {
        const session = await getServerSession(authOptions);
        if (!session || session.user.role !== "coord" || !!session.user.impersonating) {
            return NextResponse.json({ error: "Não autorizado" }, { status: 403 });
        }

        const snapshot = await db.collection("tarifas").get();
        const data = [];
        snapshot.forEach(doc => {
            data.push({ orientador: doc.id, valor: doc.data().valor || 0 });
        });

        // Sort by name
        data.sort((a, b) => a.orientador.localeCompare(b.orientador));

        return NextResponse.json(data);
    } catch (e) {
        console.error("[API TARIFAS GET] Error:", e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

export async function PUT(request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || session.user.role !== "coord" || !!session.user.impersonating) {
            return NextResponse.json({ error: "Não autorizado" }, { status: 403 });
        }

        const { orientador, valor, applyAll } = await request.json();
        const valNum = parseFloat(valor) || 0;

        if (applyAll) {
            const snapshot = await db.collection("tarifas").get();
            const batch = db.batch();
            snapshot.forEach(doc => {
                batch.update(doc.ref, { valor: valNum, updatedAt: admin.firestore.FieldValue.serverTimestamp() });
            });
            await batch.commit();
        } else if (orientador) {
            await db.collection("tarifas").doc(orientador.toUpperCase()).set({
                valor: valNum,
                updatedAt: admin.firestore.FieldValue.serverTimestamp()
            }, { merge: true });
        } else {
            return NextResponse.json({ error: "Parâmetros inválidos" }, { status: 400 });
        }

        // Trigger recalculation of payments
        try {
            await recalcPayments();
        } catch (e) {
            console.warn("Recalculate trigger failed:", e.message);
        }

        return NextResponse.json({ ok: true });
    } catch (e) {
        console.error("[API TARIFAS PUT] Error:", e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

