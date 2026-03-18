export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/firebase-admin";
import { apiCache } from "@/lib/cache";
import { fmtDate } from "@/lib/formatters";

export async function GET(request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });

        const { searchParams } = new URL(request.url);
        const queryEmail = searchParams.get("email");

        const isAdmin = session.user.role === "coord";
        const effectiveEmail = (isAdmin && queryEmail) ? queryEmail.toLowerCase() : (session.user.impersonating?.email || session.user.email).toLowerCase();
        const isOrientadorMode = session.user.role === "orientador" || !!session.user.impersonating || (isAdmin && queryEmail);

        const cacheKey = `overview:${effectiveEmail}:${session.user.role}`;

        const result = await apiCache.get(cacheKey, 60, async () => {
            // Get user info from Firestore
            const userDoc = await db.collection("users").doc(effectiveEmail).get();
            if (!userDoc.exists && effectiveEmail !== "contato.bsmethod@gmail.com") {
                return { error: "Usuário não encontrado" };
            }
            const userData = userDoc.exists ? userDoc.data() : {};
            const orientName = userData.name?.toUpperCase() || (effectiveEmail === "contato.bsmethod@gmail.com" ? "BS METHOD" : "");

            // 1. Get student status info
            const alunosSnapshot = await db.collection("alunos").get();
            let activeAlunosCount = 0;
            const excludedCategories = new Set();

            alunosSnapshot.forEach(doc => {
                const d = doc.data();
                if (d.status !== "Inativo") activeAlunosCount++;
                if (!isOrientadorMode && ["BS CLASSIC", "BS CONSULT"].includes(d.categoria)) {
                    excludedCategories.add(d.nome?.toUpperCase());
                }
            });

            // 2. Sessions Processing
            let sessoesQuery = db.collection("sessoes");
            if (isOrientadorMode && orientName) {
                sessoesQuery = sessoesQuery.where("orientador", "==", orientName);
            }

            const sessSnapshot = await sessoesQuery.get();
            let total = 0, realizadas = 0, naoRealizadas = 0, fbEnviados = 0;
            const nowTS = Date.now();
            const proximas = [];

            sessSnapshot.forEach(doc => {
                const data = doc.data();
                const alunoNome = data.aluno?.toUpperCase();
                if (!alunoNome) return;

                // FILTER: Exclude Classic/Consult for general view (Coord only)
                if (!isOrientadorMode && excludedCategories.has(alunoNome)) return;

                total++;
                const ts = data.dataHora?.toMillis() || 0;

                const status = (data.status || "").trim();
                if (status === "Realizada") {
                    realizadas++;
                } else if (status !== "Cancelada") {
                    // It's Pendente (explicit or implicit)
                    if (ts <= nowTS) naoRealizadas++;
                }

                if (data.feedbackLink) fbEnviados++;

                if (ts && ts > nowTS) {
                    proximas.push({
                        aluno: alunoNome,
                        orientador: data.orientador,
                        sessaoN: data.sessaoN,
                        dataHora: fmtDate(data.dataHora),
                        ts: ts,
                    });
                }
            });

            proximas.sort((a, b) => a.ts - b.ts);

            // 3. Payments processing
            let pagQuery = db.collection("pagamentos");
            if (isOrientadorMode && orientName) {
                pagQuery = pagQuery.where("orientador", "==", orientName);
            }
            const pagSnapshot = await pagQuery.get();
            let pagPend = 0, pagPago = 0;
            pagSnapshot.forEach(doc => {
                const d = doc.data();
                const val = parseFloat(d.valor) || 0;
                if (d.status === "Pago") pagPago += val; else pagPend += val;
            });

            // 4. Orientadores count (Only active ones)
            let oriCount = 0;
            if (isAdmin) {
                const usersSnap = await db.collection("users").get();
                usersSnap.forEach(doc => {
                    const ud = doc.data();
                    const email = doc.id.toLowerCase();
                    if (email === "contato.bsmethod@gmail.com") return;

                    const roles = ud.roles || [ud.role];
                    const isStaff = roles.includes("orientador") || roles.includes("coord");
                    if (isStaff && ud.status !== "Inativo") {
                        oriCount++;
                    }
                });
            }

            return {
                totalSessoes: total,
                realizadas,
                naoRealizadas,
                feedbackEnviados: fbEnviados,
                feedbackPendentes: realizadas - fbEnviados,
                totalAlunosAtivos: activeAlunosCount,
                totalOrientadores: oriCount,
                pagPendente: Math.round(pagPend * 100) / 100,
                pagPago: Math.round(pagPago * 100) / 100,
                proximasSessoes: proximas.slice(0, 10),
            };
        });

        if (result.error) return NextResponse.json(result, { status: 404 });
        return NextResponse.json(result);
    } catch (e) {
        console.error("[API OVERVIEW] Error:", e);
        return NextResponse.json({ error: e.message || "Unknown error in overview" }, { status: 500 });
    }
}

