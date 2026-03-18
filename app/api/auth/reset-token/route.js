import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/firebase-admin";
import admin from "firebase-admin";
import { v4 as uuidv4 } from "uuid";

export async function POST(request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || session.user.role !== "coord") {
            return NextResponse.json({ error: "Não autorizado" }, { status: 403 });
        }

        const { email } = await request.json();
        if (!email) return NextResponse.json({ error: "Email obrigatório" }, { status: 400 });

        const userRef = db.collection("users").doc(email.toLowerCase());
        const userDoc = await userRef.get();

        if (!userDoc.exists) {
            return NextResponse.json({ error: "Orientador não encontrado" }, { status: 404 });
        }

        const token = uuidv4();
        const expiry = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h

        await userRef.update({
            resetToken: token,
            resetExpiry: admin.firestore.Timestamp.fromDate(expiry),
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });

        return NextResponse.json({ ok: true, token });
    } catch (e) {
        console.error("[API RESET-TOKEN] Error:", e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
