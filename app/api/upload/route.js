import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getStorage } from "@/lib/firebase-admin";

// Map tipo labels to Storage folder names
const TIPO_TO_FOLDER = {
    "Horário de Estudo": "horarios-de-estudo",
    "Foto da Sessão": "fotos-sessao",
    "Demais Mídias": "demais-midias",
};

export async function POST(request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });

        const formData = await request.formData();
        const file = formData.get("file");
        const tipo = formData.get("tipo") || "Demais Mídias";
        const aluno = formData.get("aluno") || "geral";

        if (!file) {
            return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
        }

        const buffer = Buffer.from(await file.arrayBuffer());
        const ext = file.name.split(".").pop() || "bin";
        const uniqueName = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;

        // Build organized path: {folder}/{aluno_sanitized}/{file}
        const folder = TIPO_TO_FOLDER[tipo] || "demais-midias";
        const alunoSanitized = aluno.toUpperCase().trim().replace(/[^A-ZÀ-Ü0-9 ]/gi, "").replace(/\s+/g, "-");
        const filePath = `${folder}/${alunoSanitized}/${uniqueName}`;

        const bucket = getStorage();
        const blob = bucket.file(filePath);

        await blob.save(buffer, {
            metadata: {
                contentType: file.type,
                metadata: {
                    uploadedBy: session.user.email,
                    originalName: file.name,
                    tipo: tipo,
                    aluno: aluno,
                },
            },
        });

        // Generate a long-lived signed URL (valid for 5 years)
        const [signedUrl] = await blob.getSignedUrl({
            action: "read",
            expires: Date.now() + 5 * 365 * 24 * 60 * 60 * 1000,
        });

        return NextResponse.json({
            id: uniqueName,
            name: file.name,
            url: signedUrl,
            path: filePath,
            tipo: tipo,
        });
    } catch (e) {
        console.error("[UPLOAD] Error:", e);
        return NextResponse.json({ error: "Erro no upload: " + e.message }, { status: 500 });
    }
}
