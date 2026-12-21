import {AccessibilityRuntime} from "@/components/AccessibilityControls";
import AutomaticPageRefresh from "@/components/AutomaticPageRefresh";
import Assistant from "@/components/Assistant";
import PortalSession from "@/components/PortalSession";
import type { Metadata } from "next";
import { Inter, Playfair_Display } from "next/font/google";
const inter=Inter({subsets:["latin"],display:"swap",variable:"--font-club-sans"});
const playfair=Playfair_Display({subsets:["latin"],display:"swap",variable:"--font-club-display"});
import "./globals.css";
import "./premium.css";
import "./responsive.css";
import "./mobile-system.css";
import "./public-experience.css";
import "./portal-design.css";
import "./accessibility.css";
import "./club-workspaces.css";

export const metadata: Metadata = {
  title: "Idanre Jubilant Club | A Legacy of Unity",
  description:
    "The private digital home of Idanre Jubilant Club — heritage, service and fellowship.",
  manifest:"/manifest.webmanifest",
  appleWebApp:{capable:true,title:"Jubilant",statusBarStyle:"default"},
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
    shortcut: "/favicon.svg",
  },
  ...(process.env.NEXT_PUBLIC_SITE_URL
    ? { metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL) }
    : {}),
  openGraph: {
    title: "Idanre Jubilant Club | A Legacy of Unity",
    description:
      "A community connected by shared heritage, service and fellowship.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={inter.variable+" "+playfair.variable}>
      <body>
        <AccessibilityRuntime/>
        {children}
        <PortalSession />
        <AutomaticPageRefresh />
        <Assistant />
      </body>
    </html>
  );
}
