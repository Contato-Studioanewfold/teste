export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/firebase-admin";

/**
 * GET /api/configuracoes — load platform settings (anoLetivo, etc.)
 */
export async function GET() {
    try {
        const session = await getServerSession(authOptions);
        if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });

        const doc = await db.collection("config").doc("global").get();
        return NextResponse.json(doc.exists ? doc.data() : {});
    } catch (e) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

/**
 * POST /api/configuracoes — update settings (coord only)
 * Body can contain: { anoLetivo: { inicio, fim } } and/or { updateRole: { email, role } }
 */
export async function POST(request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || session.user.role !== "coord") {
            return NextResponse.json({ error: "Acesso restrito à coordenação" }, { status: 403 });
        }

        const body = await request.json();

        // Update ano letivo
        if (body.anoLetivo) {
            await db.collection("config").doc("global").set(
                { anoLetivo: body.anoLetivo },
                { merge: true }
            );
            return NextResponse.json({ ok: true, message: "Ano letivo salvo" });
        }

        // Update user roles (cumulative)
        if (body.updateRole) {
            const { email, roles } = body.updateRole;
            if (!roles || !Array.isArray(roles) || roles.length === 0) {
                return NextResponse.json({ error: "Pelo menos um nível de acesso é necessário" }, { status: 400 });
            }
            const validRoles = ["aluno", "orientador", "coord"];
            if (!roles.every(r => validRoles.includes(r))) {
                return NextResponse.json({ error: "Role inválido" }, { status: 400 });
            }
            // Save roles array + keep `role` as the highest-priority role for backward compat
            const primaryRole = roles.includes("coord") ? "coord" : roles.includes("orientador") ? "orientador" : "aluno";
            await db.collection("users").doc(email).update({ roles, role: primaryRole });
            return NextResponse.json({ ok: true, message: `Roles de ${email} atualizados` });
        }

        return NextResponse.json({ error: "Nenhuma ação reconhecida" }, { status: 400 });
    } catch (e) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
