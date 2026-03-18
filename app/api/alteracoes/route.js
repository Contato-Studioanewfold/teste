import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/firebase-admin";

export const dynamic = "force-dynamic";

export async function GET() {
    try {
        const session = await getServerSession(authOptions);
        if (!session || session.user.role !== "coord" || !!session.user.impersonating) {
            return NextResponse.json({ error: "Não autorizado" }, { status: 403 });
        }

        const snapshot = await db.collection("alteracoes")
            .orderBy("createdAt", "desc")
            .limit(100)
            .get();

        const data = snapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data(),
            // Ensure compatibility with frontend expectations
            dataRegistro: doc.data().dataRegistro || "",
            status: doc.data().status || "",
            aluno: doc.data().aluno || "",
            orientador: doc.data().orientador || "",
            sessaoN: doc.data().sessaoN || "",
            dataOriginal: doc.data().dataOriginal || "",
            dataNovo: doc.data().dataNovo || "",
        }));

        return NextResponse.json(data);
    } catch (e) {
        console.error("[API ALTERACOES GET] Error:", e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
