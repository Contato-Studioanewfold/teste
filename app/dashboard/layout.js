"use client";
import { useSession, signOut, SessionProvider } from "next-auth/react";
import { useRouter, usePathname } from "next/navigation";
import { useState, useEffect } from "react";
import Link from "next/link";
import html2canvas from "html2canvas";

const COORD_TABS = [
    { id: "dashboard", path: "/dashboard", icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 20V10M12 20V4M6 20v-6" /></svg>, label: "Visão Geral", section: "PRINCIPAL" },
    { id: "sessoes", path: "/dashboard/sessoes", icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" /><rect x="8" y="2" width="8" height="4" rx="1" ry="1" /></svg>, label: "Sessões" },
    { id: "feedbacks", path: "/dashboard/feedbacks", icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>, label: "Feedbacks" },
    { id: "pagamentos", path: "/dashboard/pagamentos", icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="12" y1="1" x2="12" y2="23" /><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>, label: "Pagamentos" },
    { id: "orientadores", path: "/dashboard/orientadores", icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>, label: "Orientadores", section: "ADMINISTRAÇÃO" },
    { id: "matriculas", path: "/dashboard/matriculas", icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 10v6M2 10l10-5 10 5-10 5z" /><path d="M6 12v5c3 3 9 3 12 0v-5" /></svg>, label: "Alunos" },
    { id: "configuracoes", path: "/dashboard/configuracoes", icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>, label: "Configurações", section: "CONTA" },
    { id: "reportar-erro", path: "#", icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12" y2="17.01" /></svg>, label: "Reportar Erro", section: "SUPORTE" },
];

const ORI_TABS = [
    { id: "dashboard", path: "/dashboard", icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 20V10M12 20V4M6 20v-6" /></svg>, label: "Visão Geral", section: "PRINCIPAL" },
    { id: "meus-alunos", path: "/dashboard/meus-alunos", icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 10v6M2 10l10-5 10 5-10 5z" /><path d="M6 12v5c3 3 9 3 12 0v-5" /></svg>, label: "Meus Alunos", section: "MEU PAINEL" },
    { id: "sessoes", path: "/dashboard/sessoes", icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" /><rect x="8" y="2" width="8" height="4" rx="1" ry="1" /></svg>, label: "Minhas Sessões" },
    { id: "feedbacks", path: "/dashboard/feedbacks", icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>, label: "Meus Feedbacks" },
    { id: "configuracoes", path: "/dashboard/configuracoes", icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>, label: "Configurações", section: "CONTA" },
    { id: "reportar-erro", path: "#", icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12" y2="17.01" /></svg>, label: "Reportar Erro", section: "SUPORTE" },
];

const CLASSIC_TABS = [
    { id: "dashboard", path: "/dashboard", icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 20V10M12 20V4M6 20v-6" /></svg>, label: "Visão Geral", section: "PRINCIPAL" },
    { id: "sessoes", path: "/dashboard/sessoes", icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" /><rect x="8" y="2" width="8" height="4" rx="1" ry="1" /></svg>, label: "Sessões" },
    { id: "feedbacks", path: "/dashboard/feedbacks", icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>, label: "Feedbacks" },
    { id: "matriculas", path: "/dashboard/matriculas", icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 10v6M2 10l10-5 10 5-10 5z" /><path d="M6 12v5c3 3 9 3 12 0v-5" /></svg>, label: "Alunos" },
    { id: "configuracoes", path: "/dashboard/configuracoes", icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>, label: "Configurações", section: "CONTA" },
    { id: "reportar-erro", path: "#", icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12" y2="17.01" /></svg>, label: "Reportar Erro", section: "SUPORTE" },
];

function DashboardContent({ children }) {
    const { data: session, status, update } = useSession();
    const router = useRouter();
    const pathname = usePathname();
    const [theme, setTheme] = useState("dark");
    const [roleOverride, setRoleOverride] = useState(null);
    const [isCollapsed, setIsCollapsed] = useState(false);
    const [isReportModalOpen, setIsReportModalOpen] = useState(false);
    const [autoScreenshot, setAutoScreenshot] = useState(null);

    useEffect(() => {
        const savedCollapsed = localStorage.getItem("bsflow_sidebar_collapsed");
        if (savedCollapsed === "true") setIsCollapsed(true);
    }, []);

    const toggleSidebar = () => {
        const next = !isCollapsed;
        setIsCollapsed(next);
        localStorage.setItem("bsflow_sidebar_collapsed", String(next));
    };

    useEffect(() => {
        const saved = localStorage.getItem("bsflow_role_override");
        if (saved) setRoleOverride(saved);
    }, []);

    const toggleRole = async () => {
        const next = (roleOverride || session?.user?.role) === "coord" ? "orientador" : "coord";
        setRoleOverride(next);
        localStorage.setItem("bsflow_role_override", next);
        await fetch("/api/auth/role", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ role: next })
        });
        await update();
        window.location.href = "/dashboard";
    };

    useEffect(() => {
        const savedTheme = localStorage.getItem("bsflow_theme") || "dark";
        setTheme(savedTheme);
        document.documentElement.setAttribute("data-theme", savedTheme);
    }, []);

    const toggleTheme = () => {
        const nt = theme === "dark" ? "light" : "dark";
        setTheme(nt);
        localStorage.setItem("bsflow_theme", nt);
        document.documentElement.setAttribute("data-theme", nt);
    };

    useEffect(() => {
        if (status === "unauthenticated") router.replace("/");
    }, [status, router]);

    const handleStopImpersonate = async () => {
        await fetch("/api/auth/impersonate", { method: "POST", body: JSON.stringify({ email: null }) });
        await update();
        window.location.href = "/dashboard/orientadores";
    };

    const isBruno = session?.user?.email?.toLowerCase() === "contato.bsmethod@gmail.com";
    const isImpersonating = !!session?.user?.impersonating;
    const currentRole = isImpersonating ? "orientador" : (roleOverride || session?.user?.role);
    const isCoord = currentRole === "coord";
    const isMethod = isBruno && !isCoord && !isImpersonating;

    useEffect(() => {
        if (isMethod) {
            document.documentElement.setAttribute("data-theme", "classic");
        } else {
            document.documentElement.setAttribute("data-theme", theme);
        }
    }, [isMethod, theme]);

    if (status === "loading" || !session) {
        return <div className="login-wrap"><div className="loading"><div className="spinner"></div></div></div>;
    }

    const tabs = isCoord ? COORD_TABS : (isMethod ? CLASSIC_TABS : ORI_TABS);
    const adminEmails = ["bernardomansure@gmail.com", "contato.bsmethod@gmail.com"];
    const canSwitch = adminEmails.includes(session.user.email.toLowerCase());

    const formatDisplayName = (name) => {
        if (!name) return "";
        const parts = name.toLowerCase().split(" ").filter(p => p.length > 0);
        const capitalized = parts.map(p => p.charAt(0).toUpperCase() + p.slice(1));
        return capitalized.slice(0, 2).join(" ");
    };

    const displayName = formatDisplayName(
        isImpersonating
            ? session.user.impersonating.name
            : (isBruno ? "Bruno Souza" : (session.user.name || session.user.email))
    );

    const brandLabel = isImpersonating ? `Modo Suporte` : (isCoord ? "Coordenação Pedagógica" : (isMethod ? "BS Method" : "Portal do Orientador"));

    return (
        <div className={`app-layout ${isCollapsed ? 'sidebar-hidden' : ''}`}>
            {!isCollapsed && (
                <div className="sidebar">
                    <button
                        onClick={toggleSidebar}
                        className="sidebar-toggle"
                        title="Minimizar Barra Lateral"
                    >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14, pointerEvents: "none" }}>
                            <title>Minimizar Barra Lateral</title>
                            <line x1="3" y1="12" x2="21" y2="12" />
                            <line x1="3" y1="6" x2="21" y2="6" />
                            <line x1="3" y1="18" x2="21" y2="18" />
                        </svg>
                    </button>
                    <div className="brand">
                        <div className="brand-row" style={{ marginTop: 10, marginBottom: 12, justifyContent: 'center' }}>
                            {isMethod ? (
                                <img src="/bs-method-logo.png" alt="BS Method Logo" style={{ height: 60, objectFit: 'contain' }} />
                            ) : (
                                <img src="/logo-bsflow-dark-transparent.png" alt="BS Flow Logo" style={{
                                    height: 48, maxWidth: '100%', objectFit: 'contain',
                                    filter: theme === "light" ? "brightness(0.65) contrast(1.2)" : "none"
                                }} />
                            )}
                        </div>
                        <div className="sub-brand">{brandLabel}</div>
                    </div>
                    <nav>
                        {tabs.map((t) => (
                            <div key={t.id}>
                                {t.section && <div className="nav-section">{t.section}</div>}
                                {t.id === "reportar-erro" ? (
                                    <button
                                        onClick={async () => {
                                            try {
                                                const canvas = await html2canvas(document.body, {
                                                    scale: 0.5, // Reduzir escala para upload mais rápido
                                                    useCORS: true,
                                                    logging: false
                                                });
                                                setAutoScreenshot(canvas.toDataURL("image/jpeg", 0.7));
                                            } catch (e) { console.error("Screenshot error:", e); }
                                            setIsReportModalOpen(true);
                                        }}
                                        className="nav-item"
                                        style={{ width: '100%', background: 'none', border: 'none', textAlign: 'left', cursor: 'pointer', outline: 'none' }}
                                    >
                                        <span className="icon">{t.icon}</span>
                                        <span className="nav-label">{t.label}</span>
                                    </button>
                                ) : (
                                    <Link
                                        href={t.path}
                                        className={`nav-item ${pathname === t.path ? "active" : ""}`}
                                    >
                                        <span className="icon">{t.icon}</span>
                                        <span className="nav-label">{t.label}</span>
                                    </Link>
                                )}
                            </div>
                        ))}
                    </nav>
                    <div className="user-info" style={{ flexDirection: "column", gap: 8, alignItems: "stretch" }}>
                        <button onClick={toggleTheme} style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, background: "var(--bg3)", border: "1px solid var(--border)", padding: "8px", borderRadius: "var(--radius-sm)", color: "var(--txt2)", fontSize: 11, cursor: "pointer", fontWeight: 600 }}>
                            {theme === "dark" ? (
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14 }}>
                                    <circle cx="12" cy="12" r="5" />
                                    <line x1="12" y1="1" x2="12" y2="3" />
                                    <line x1="12" y1="21" x2="12" y2="23" />
                                    <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                                    <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                                    <line x1="1" y1="12" x2="3" y2="12" />
                                    <line x1="21" y1="12" x2="23" y2="12" />
                                    <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
                                    <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
                                </svg>
                            ) : (
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14 }}>
                                    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                                </svg>
                            )}
                            {theme === "dark" ? "Layout Claro" : "Layout Escuro"}
                        </button>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                            <div style={{ display: "flex", flexDirection: "column", overflow: "hidden" }}>
                                <span className="user-name" style={{ fontSize: 13, fontWeight: 700 }}>
                                    {displayName}
                                </span>
                                {isImpersonating && (
                                    <span style={{ color: "var(--yellow)", fontSize: 10, fontWeight: 600 }}>Suporte</span>
                                )}
                            </div>
                            <div style={{ display: "flex", gap: 4 }}>
                                {isImpersonating && (
                                    <button
                                        className="header-action-btn logout-btn"
                                        onClick={handleStopImpersonate}
                                        title="Sair do Modo Suporte"
                                        style={{ color: "var(--yellow)", display: "flex", alignItems: "center" }}
                                    >
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 18, height: 18, pointerEvents: "none" }}>
                                            <path d="M9 14L4 9l5-5" />
                                            <path d="M20 21v-7a4 4 0 0 0-4-4H4" />
                                        </svg>
                                    </button>
                                )}
                                {canSwitch && !isImpersonating && (
                                    <button className="header-action-btn switch-btn" onClick={toggleRole} title="Alternar Perfil" style={{ display: "flex", alignItems: "center" }}>
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 18, height: 18, pointerEvents: "none" }}>
                                            <path d="M7 10L3 6l4-4" />
                                            <path d="M3 6h21" />
                                            <path d="M17 14l4 4-4 4" />
                                            <path d="M21 18H0" />
                                        </svg>
                                    </button>
                                )}
                                <button className="header-action-btn logout-btn" onClick={() => signOut({ callbackUrl: "/" })} title="Fazer Logout" style={{ display: "flex", alignItems: "center" }}>
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 18, height: 18, pointerEvents: "none" }}>
                                        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                                        <polyline points="16 17 21 12 16 7" />
                                        <line x1="21" y1="12" x2="9" y2="12" />
                                    </svg>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
            <div className="main-content">
                {isCollapsed && (
                    <button
                        onClick={toggleSidebar}
                        className="sidebar-toggle collapsed"
                        style={{ position: 'fixed', top: 12, left: 12, zIndex: 1000 }}
                        title="Expandir Barra Lateral"
                    >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14, pointerEvents: "none" }}>
                            <title>Expandir Barra Lateral</title>
                            <line x1="3" y1="12" x2="21" y2="12" />
                            <line x1="3" y1="6" x2="21" y2="6" />
                            <line x1="3" y1="18" x2="21" y2="18" />
                        </svg>
                    </button>
                )}
                {children}
            </div>
            {isReportModalOpen && (
                <ErrorReportModal
                    userEmail={session.user.email}
                    initialScreenshot={autoScreenshot}
                    onClose={() => {
                        setIsReportModalOpen(false);
                        setAutoScreenshot(null);
                    }}
                />
            )}
        </div>
    );
}

function ErrorReportModal({ userEmail, onClose, initialScreenshot }) {
    const [description, setDescription] = useState("");
    const [priority, setPriority] = useState("Moderado");
    const [file, setFile] = useState(null);
    const [preview, setPreview] = useState(initialScreenshot || null);
    const [sending, setSending] = useState(false);
    const [done, setDone] = useState(false);

    useEffect(() => {
        if (initialScreenshot) {
            // Convert dataURL to File object for upload
            fetch(initialScreenshot)
                .then(res => res.blob())
                .then(blob => {
                    const f = new File([blob], "auto-screenshot.jpg", { type: "image/jpeg" });
                    setFile(f);
                });
        }
    }, [initialScreenshot]);

    const handleFile = (e) => {
        const f = e.target.files[0];
        if (f) {
            setFile(f);
            const reader = new FileReader();
            reader.onloadend = () => setPreview(reader.result);
            reader.readAsDataURL(f);
        }
    };

    const submit = async () => {
        if (!description) return alert("Por favor, descreva o erro.");
        setSending(true);
        try {
            const fd = new FormData();
            fd.append("description", description);
            fd.append("priority", priority);
            if (file) fd.append("file", file);

            const res = await fetch("/api/report-error", { method: "POST", body: fd });
            if (res.ok) setDone(true);
            else alert("Erro ao enviar reporte. Tente novamente.");
        } catch (e) {
            alert("Erro de conexão.");
        } finally {
            setSending(false);
        }
    };

    const now = new Date().toLocaleString('pt-BR');

    return (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }} style={{ zIndex: 3000 }}>
            <div className="modal" style={{ width: 480 }}>
                <h3 style={{ margin: 0, display: "flex", alignItems: "center", gap: 10 }}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 22, height: 22, color: "var(--brand)" }}>
                        <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                        <line x1="12" y1="9" x2="12" y2="13" />
                        <line x1="12" y1="17" x2="12" y2="17.01" />
                    </svg>
                    Reportar Erro
                </h3>
                <p style={{ fontSize: 12, color: "var(--txt3)", marginBottom: 20 }}>
                    Relate problemas técnicos para que possamos analisar com detalhes.
                </p>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 16 }}>
                    <div>
                        <label style={{ display: "block", fontSize: 10, textTransform: "uppercase", color: "var(--txt3)", fontWeight: 700, marginBottom: 4 }}>Sua Conta</label>
                        <div style={{ fontSize: 13, color: "var(--txt)", fontWeight: 600 }}>{userEmail}</div>
                    </div>
                    <div>
                        <label style={{ display: "block", fontSize: 10, textTransform: "uppercase", color: "var(--txt3)", fontWeight: 700, marginBottom: 4 }}>Data/Hora</label>
                        <div style={{ fontSize: 13, color: "var(--txt2)" }}>{now}</div>
                    </div>
                </div>

                <label style={{ display: "block", fontSize: 10, textTransform: "uppercase", color: "var(--txt3)", fontWeight: 700, marginBottom: 4 }}>Prioridade</label>
                <select
                    value={priority}
                    onChange={e => setPriority(e.target.value)}
                    style={{ width: "100%", background: "var(--bg3)", border: "1px solid var(--border2)", borderRadius: 8, padding: "8px 12px", color: "var(--txt)", fontSize: 13, marginBottom: 16 }}
                >
                    <option value="Urgente">🚨 Urgente (Impede o uso)</option>
                    <option value="Moderado">🟡 Moderado (Dificulta o uso)</option>
                    <option value="Detalhe">🔎 Detalhe (Ajuste visual/sugestão)</option>
                </select>

                <label style={{ display: "block", fontSize: 10, textTransform: "uppercase", color: "var(--txt3)", fontWeight: 700, marginBottom: 4 }}>Descrição do Erro</label>
                <textarea
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                    placeholder="O que aconteceu? Como podemos reproduzir o erro?"
                    style={{ width: "100%", background: "var(--bg3)", border: "1px solid var(--border2)", borderRadius: 8, padding: "12px", color: "var(--txt)", fontSize: 13, minHeight: 100, marginBottom: 16, resize: "none" }}
                />

                <label style={{ display: "block", fontSize: 10, textTransform: "uppercase", color: "var(--txt3)", fontWeight: 700, marginBottom: 4 }}>Print do Erro (Opcional)</label>
                <div style={{ position: "relative", width: "100%", height: 80, border: "2px dashed var(--border2)", borderRadius: 12, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", marginBottom: 20 }}>
                    {preview ? (
                        <img src={preview} alt="Preview" style={{ width: "100%", height: "100%", objectFit: "cover", opacity: 0.6 }} />
                    ) : null}
                    <input
                        type="file"
                        accept="image/*"
                        onChange={handleFile}
                        style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", opacity: 0, cursor: "pointer" }}
                    />
                    <div style={{ position: "absolute", pointerEvents: "none", fontSize: 11, color: "var(--txt2)", fontWeight: 600, background: "rgba(0,0,0,0.4)", padding: "4px 8px", borderRadius: 4 }}>
                        {file ? file.name : "Clique para anexar imagem"}
                    </div>
                </div>

                {done ? (
                    <div style={{ background: "rgba(0,200,100,0.1)", color: "var(--green)", padding: 12, borderRadius: 8, fontSize: 13, textAlign: "center", fontWeight: 600 }}>
                        ✅ Reporte enviado com sucesso! Obrigado pela ajuda.
                        <button className="action-btn" onClick={onClose} style={{ marginLeft: 12, padding: "6px 14px" }}>Fechar</button>
                    </div>
                ) : (
                    <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
                        <button className="action-btn secondary" onClick={onClose} disabled={sending}>Cancelar</button>
                        <button className="action-btn" onClick={submit} disabled={sending}>
                            {sending ? "Enviando..." : "Enviar Reporte"}
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}

export default function DashboardLayout({ children }) {
    return (
        <SessionProvider>
            <DashboardContent>{children}</DashboardContent>
        </SessionProvider>
    );
}
