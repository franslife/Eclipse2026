import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Eclipse 2026 · Cuenta atrás desde España",
  description: "Sigue el eclipse total de Sol del 12 de agosto de 2026 con horarios oficiales, avisos y modo de prueba.",
  icons: { icon: "/favicon.svg", shortcut: "/favicon.svg" },
  openGraph: {
    title: "Eclipse 2026 · Cuenta atrás desde España",
    description: "Horarios oficiales, avisos de seguridad y seguimiento en directo.",
    type: "website",
    locale: "es_ES",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "Eclipse 2026 · 12 de agosto · España" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Eclipse 2026 · Cuenta atrás desde España",
    description: "Horarios oficiales, avisos de seguridad y seguimiento en directo.",
    images: ["/og.png"],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="es"><body>{children}</body></html>;
}
