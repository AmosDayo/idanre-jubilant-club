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
const fallback =
  "https://images.unsplash.com/photo-1528605248644-14dd04022da1?auto=format&fit=crop&w=1600&q=85";
export default async function AccessLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const db = await createClient();
  const [site, photos] = await Promise.all([
    db.from("site_settings").select("content").eq("id", "main").maybeSingle(),
    db
      .from("gallery_media")
      .select("media_url")
      .eq("media_type", "image")
      .eq("is_published", true)
      .order("created_at", { ascending: false })
      .limit(1),
  ]);
  const images = Array.from(
    new Set(
      [
        site.data?.content?.heroImageUrl || fallback,
        photos.data?.[0]?.media_url,
      ].filter(
        (url): url is string =>
          typeof url === "string" && /^https:\/\//.test(url),
      ),
    ),
  );
  return (
    <div
      className={["membership-access", sans.variable, serif.variable].join(" ")}
    >
      <aside className="access-story">
        {images.map((url, i) => (
          <div
            key={url}
            aria-hidden="true"
            className={"access-photo photo-" + i}
            style={{ backgroundImage: "url(" + JSON.stringify(url) + ")" }}
          />
        ))}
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
