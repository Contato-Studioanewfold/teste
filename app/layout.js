import "./globals.css";

export const metadata = {
    title: "BS Flow",
    description: "Plataforma de Coordenação Pedagógica — BS Method",
};

export default function RootLayout({ children }) {
    return (
        <html lang="pt-BR">
            <body>{children}</body>
        </html>
    );
}
