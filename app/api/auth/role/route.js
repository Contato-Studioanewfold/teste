import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { cookies } from "next/headers";

export async function POST(request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session) {
            return NextResponse.json({ error: "Access denied" }, { status: 403 });
        }

        const { role } = await request.json();

        const cookieStore = cookies();

        if (role) {
            // Set role override cookie
            cookieStore.set("bsflow_role_override", role, {
                path: "/",
                maxAge: 60 * 60 * 24 * 30, // 30 days
                httpOnly: true,
                sameSite: "lax",
            });
        } else {
            cookieStore.delete("bsflow_role_override");
        }

        return NextResponse.json({ success: true });
    } catch (e) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
