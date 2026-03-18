import { NextResponse } from "next/server";
import { db } from "@/lib/firebase-admin";
import admin from "firebase-admin";
import bcrypt from "bcryptjs";

export async function POST(request) {
    try {
        const { token, password } = await request.json();
        if (!token || !password) return NextResponse.json({ error: "Dados incompletos" }, { status: 400 });

        const snapshot = await db.collection("users")
            .where("resetToken", "==", token)
            .limit(1).get();

        if (snapshot.empty) {
            return NextResponse.json({ error: "Token inválido" }, { status: 404 });
        }

        const userDoc = snapshot.docs[0];
        const userData = userDoc.data();

        // Check expiry
        if (userData.resetExpiry && userData.resetExpiry.toDate() < new Date()) {
            return NextResponse.json({ error: "Token expirado" }, { status: 400 });
        }

        const hashed = await bcrypt.hash(password, 10);

        await userDoc.ref.update({
            passwordHash: hashed,
            resetToken: admin.firestore.FieldValue.delete(),
            resetExpiry: admin.firestore.FieldValue.delete(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });

        return NextResponse.json({ ok: true });
    } catch (e) {
        console.error("[API SETUP-PASSWORD] Error:", e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
