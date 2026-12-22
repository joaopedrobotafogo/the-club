import type { Metadata, Viewport } from "next";
import { Jersey_10, JetBrains_Mono, Pixelify_Sans, Press_Start_2P } from "next/font/google";
import "./globals.css";
import { Natal } from "@/components/natal/Natal";

const jersey = Jersey_10({ variable: "--font-jersey", subsets: ["latin"], weight: "400" });
// visual Arcade: corpo em Pixelify Sans, títulos em Press Start 2P.
// display "block": enquanto a fonte pixel carrega o texto espera, em vez de aparecer antes numa fonte comum.
const pix = Pixelify_Sans({ variable: "--font-pix", subsets: ["latin", "latin-ext"], weight: ["400", "500", "600", "700"], display: "block" });
// números de dinheiro: fonte mais legível (0 cortado, 1 e 7 bem diferentes), o resto continua pixel
const num = JetBrains_Mono({ variable: "--font-num", subsets: ["latin"], weight: ["500", "700"], display: "swap" });
const arcade = Press_Start_2P({ variable: "--font-arcade", subsets: ["latin", "latin-ext"], weight: "400", display: "block" });

export const metadata: Metadata = {
  title: "The Club",
  description: "Seu jogador, seu clube, sua história no futebol. Fut7 com os amigos.",
  applicationName: "The Club",
  appleWebApp: { capable: true, title: "The Club", statusBarStyle: "black-translucent" },
  other: { "apple-mobile-web-app-capable": "yes" },   // iPhones mais antigos só entendem este nome
};

export const viewport: Viewport = {
  themeColor: "#111a2c",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${jersey.variable} ${pix.variable} ${arcade.variable} ${num.variable} h-full antialiased`} data-skin="a">
      <body className="min-h-full"><Natal />{children}</body>
    </html>
  );
}
