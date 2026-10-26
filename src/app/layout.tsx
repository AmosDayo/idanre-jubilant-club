import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Idanre Jubilant Club | A Legacy of Unity",
  description: "The private digital home of Idanre Jubilant Club — heritage, service and fellowship.",
  icons: { icon: "/icon.svg", shortcut: "/icon.svg" },
  ...(process.env.NEXT_PUBLIC_SITE_URL ? { metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL) } : {}),
  openGraph: {
    title: "Idanre Jubilant Club | A Legacy of Unity",
    description: "A community connected by shared heritage, service and fellowship.",
    type: "website"
  }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
