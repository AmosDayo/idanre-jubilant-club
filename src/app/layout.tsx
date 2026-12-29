import {AccessibilityRuntime} from "@/components/AccessibilityControls";
import AutomaticPageRefresh from "@/components/AutomaticPageRefresh";
import Assistant from "@/components/Assistant";
import PortalSession from "@/components/PortalSession";
import type { Metadata, Viewport } from "next";
import {ClubInstallProvider} from "@/components/InstallClubApp";
import {brandAssets} from "@/lib/brand-assets.generated";
import { Inter, Playfair_Display } from "next/font/google";
const inter=Inter({subsets:["latin"],display:"swap",variable:"--font-club-sans"});
const playfair=Playfair_Display({subsets:["latin"],display:"swap",variable:"--font-club-display"});
import "./globals.css";
import "./design-tokens.css";
import "./premium.css";
import "./responsive.css";
import "./mobile-system.css";
import "./public-experience.css";
import "./portal-design.css";
import "./accessibility.css";
import "./club-workspaces.css";
import "./pwa-install.css";
import "./design-system.css";
import "./support-v5.css";
import "./mobile-viewport.css";

export const viewport: Viewport = {themeColor:"#102b3f",width:"device-width",initialScale:1,viewportFit:"cover"};

export const metadata: Metadata = {
  title: "Idanre Jubilant Club | A Legacy of Unity",
  description:
    "The private digital home of Idanre Jubilant Club — heritage, service and fellowship.",
  manifest:"/manifest.webmanifest",
  appleWebApp:{capable:true,title:"Jubilant",statusBarStyle:"default"},
  icons: {
    icon: [{ url: brandAssets.mark, type: "image/svg+xml" }, {url:brandAssets.icon192, sizes:"192x192",type:"image/png"}],
    shortcut: brandAssets.mark,
    apple: [{url:brandAssets.apple,sizes:"180x180",type:"image/png"}],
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
        <ClubInstallProvider>
          <AccessibilityRuntime/>
          <div id="ijc-viewport-shell">
            <div id="ijc-page-root">{children}</div>
            <div id="ijc-mobile-dock-host"/>
          </div>
          <PortalSession />
          <AutomaticPageRefresh />
          <Assistant />
        </ClubInstallProvider>
      </body>
    </html>
  );
}
