import { homeHeroImage } from "@/lib/homeHero";
import Image from "next/image";
import Link from "next/link";
import { Inter, Playfair_Display } from "next/font/google";
import { createClient } from "@/lib/supabase/server";
import { Mountain, ShieldCheck } from "lucide-react";
import "./access.css";
const sans = Inter({ subsets: ["latin"], variable: "--access-sans" });
const serif = Playfair_Display({
  subsets: ["latin"],
  variable: "--access-serif",
});
export default function AccessLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AccessStory>{children}</AccessStory>;
}
export async function AccessStory({
  children,
  heroOnly = false,
}: {
  heroOnly?: boolean;
  children: React.ReactNode;
}) {
  const db = await createClient();
  const [site, photos] = await Promise.all([
    db.from("site_settings").select("content").eq("id", "main").maybeSingle(),
    heroOnly
      ? null
      : db
          .from("gallery_media")
          .select("media_url")
          .eq("media_type", "image")
          .eq("is_published", true)
          .order("created_at", { ascending: false })
          .limit(1),
  ]);
  const hero = homeHeroImage(site.data?.content?.heroImageUrl);
  const secondary = photos?.data?.[0]?.media_url;
  return (
    <div
      className={["membership-access", sans.variable, serif.variable].join(" ")}
    >
      <aside className="access-story">
        <Image
          src={hero}
          alt=""
          fill
          priority
          unoptimized
          className="access-photo object-cover object-center"
        />
        {secondary && secondary !== hero && /^https:\/\//.test(secondary) && (
          <div
            aria-hidden="true"
            className="access-photo photo-1"
            style={{
              backgroundImage: "url(" + JSON.stringify(secondary) + ")",
            }}
          />
        )}
        <svg className="hill-lines" viewBox="0 0 800 350" aria-hidden="true">
          {Array.from({ length: 16 }, (_, i) => (
            <path
              key={i}
              d={
                "M-5 " +
                (140 + i * 12) +
                " Q120 " +
                (75 + i * 8) +
                " 240 " +
                (144 + i * 8) +
                " T525 " +
                (100 + i * 10) +
                " T805 " +
                (80 + i * 11)
              }
            />
          ))}
        </svg>
        <Link className="access-mark" href="/">
          <span>
            <Mountain size={25} />
          </span>
          Idanre Jubilant Club
        </Link>
        <div className="access-motto">
          <div>Idanre · Ondo State</div>
          <p>
            Rooted in heritage.
            <br />
            <em>United in purpose.</em>
          </p>
        </div>
        <div className="access-values">
          Unity <i /> Progress <i /> Service
        </div>
      </aside>
      <div className="access-body">
        <div className="access-sheet">
          {children}
          <footer>
            <ShieldCheck size={15} /> Secure member access <span>·</span>{" "}
            <Link href="/privacy">Privacy</Link>
          </footer>
        </div>
      </div>
    </div>
  );
}
