import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/firebase-admin";
import admin from "firebase-admin";
import bcrypt from "bcryptjs";

export async function POST(request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session) {
            return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
        }

        const { currentPassword, newPassword } = await request.json();
        if (!currentPassword || !newPassword) {
            return NextResponse.json({ error: "Campos obrigatórios faltando" }, { status: 400 });
        }

        const email = session.user.email.toLowerCase();
        const userDoc = await db.collection("users").doc(email).get();

        if (!userDoc.exists) {
            return NextResponse.json({ error: "Usuário não encontrado na base de dados" }, { status: 404 });
        }

        const userData = userDoc.data();
        const currentHash = userData.passwordHash || "";

        // Verify current password
        const isValid = await bcrypt.compare(currentPassword, currentHash);
        if (!isValid) {
            return NextResponse.json({ error: "Senha atual incorreta" }, { status: 400 });
        }

        // Hash new password
        const newHash = await bcrypt.hash(newPassword, 10);

        // Update Firestore
        await userDoc.ref.update({
            passwordHash: newHash,
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });

        return NextResponse.json({ ok: true });
    } catch (e) {
        console.error("[PROFILE_API] Error:", e.message);
        return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 });
    }
}
