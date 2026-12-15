import { homeHeroImage } from "@/lib/homeHero";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  ShieldCheck,
  Users,
  Handshake,
  Landmark,
  Play,
  CalendarDays,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import ResponsiveAccountNavigation from "@/components/ResponsiveAccountNavigation";
import SocialBrandIcon from "@/components/SocialBrandIcon";
import { signedAvatarUrl } from "@/lib/supabase/avatars";
import { formatClubEventDateTime } from "@/lib/club-event-datetime";

export const dynamic = "force-dynamic";

type SocialKey =
  "facebook" | "x" | "instagram" | "whatsapp" | "linkedin" | "youtube";

const values = [
  {
    icon: Handshake,
    title: "Unity & Fellowship",
    text: "A lasting bond built on friendship, shared heritage and mutual support.",
  },
  {
    icon: Landmark,
    title: "Service & Legacy",
    text: "Turning collective goodwill into meaningful impact for our community.",
  },
  {
    icon: ShieldCheck,
    title: "Trust & Accountability",
    text: "A culture of transparency, responsibility and respect for every member.",
  },
];

const socialLinks: Array<{ label: string; key: SocialKey }> = [
  { label: "Facebook", key: "facebook" },
  { label: "X", key: "x" },
  { label: "Instagram", key: "instagram" },
  { label: "WhatsApp", key: "whatsapp" },
  { label: "LinkedIn", key: "linkedin" },
  { label: "YouTube", key: "youtube" },
];

type HomepageContent = {
  heroTitle: string;
  heroTagline: string;
  heroDescription: string;
  heroImageUrl: string;
  primaryCtaLabel: string;
  primaryCtaUrl: string;
  secondaryCtaLabel: string;
  secondaryCtaUrl: string;
  aboutTitle: string;
  aboutText: string;
  aboutImageUrl: string;
  announcement: string;
  contactEmail: string;
  impactTitle: string;
  impactText: string;
  impactImageUrl: string;
  valuesTitle: string;
  values: Array<{ title: string; text: string }>;
  eventsTitle: string;
  eventsDescription: string;
  galleryTitle: string;
  galleryDescription: string;
  executivesTitle: string;
  quickLinks: Array<{ label: string; href: string }>;
  socialLinks: Record<string, string>;
  executives: Array<{
    name: string;
    title: string;
    bio?: string;
    imageUrl?: string;
  }>;
};
type GalleryItem = {
  id: string;
  title: string;
  caption: string;
  media_url: string;
  media_type: "image" | "video";
};
type EventItem = {
  id: string;
  title: string;
  description: string | null;
  event_date: string;
  venue: string | null;
};

const fallbackContent: HomepageContent = {
  heroTitle: "A shared heritage. A lasting legacy.",
  heroTagline: "Unity • Progress • Service",
  heroDescription:
    "Idanre Jubilant Club brings members together through shared heritage, mutual support, and service to the community.",
  heroImageUrl: homeHeroImage(),
  primaryCtaLabel: "Apply for membership",
  primaryCtaUrl: "/signup",
  secondaryCtaLabel: "Discover our story",
  secondaryCtaUrl: "#heritage",
  aboutTitle: "Rooted in Idanre. Moving forward together.",
  aboutText:
    "We build lasting friendships, support one another, and turn shared purpose into meaningful service for our community.",
  aboutImageUrl: "",
  announcement: "",
  contactEmail: "",
  impactTitle: "Fellowship in action.",
  impactText:
    "Through club gatherings and community initiatives, members work together, support one another, and make progress they can share with the club.",
  impactImageUrl: "",
  valuesTitle: "The values we share",
  values,
  eventsTitle: "Make room for what matters.",
  eventsDescription:
    "Gatherings, community initiatives and shared moments keep our relationships strong.",
  galleryTitle: "Moments worth sharing.",
  galleryDescription:
    "A glimpse of the people, gatherings and community work that make our club special.",
  executivesTitle: "Meet our executives",
  quickLinks: [
    { label: "Our Heritage", href: "#heritage" },
    { label: "Our Values", href: "#values" },
    { label: "Events", href: "#events" },
    { label: "Gallery", href: "#gallery" },
  ],
  socialLinks: {},
  executives: [],
};

function validLink(value: string): string | null {
  if (value.startsWith("/") && !value.startsWith("//") && !value.includes("\\"))
    return value;
  if (/^https:\/\/[^\s]+$/i.test(value)) return value;
  if (/^#[a-zA-Z0-9_-]+$/.test(value)) return value;
  return null;
}

export default async function PublicSite({
  section = "",
}: {
  section?: string;
}) {
  const supabase = await createClient();
  const [
    { data: settingsRow, error: settingsError },
    { data: galleryData, error: galleryError },
    { data: eventsData, error: eventsError },
    {
      data: { user },
      error: authError,
    },
  ] = await Promise.all([
    supabase
      .from("site_settings")
      .select("content")
      .eq("id", "main")
      .maybeSingle(),
    supabase
      .from("gallery_media")
      .select("id,title,caption,media_url,media_type")
      .eq("is_published", true)
      .order("created_at", { ascending: false })
      .limit(section === "gallery" ? 100 : 6),
    supabase
      .from("events")
      .select("id,title,description,event_date,venue")
      .is("cancelled_at", null)
      .gte("event_date", new Date().toISOString())
      .order("event_date")
      .limit(3),
    supabase.auth.getUser(),
  ]);
  if (settingsError || galleryError || eventsError || authError)
    console.error(
      "Some homepage content or account details could not be loaded.",
      { settingsError, galleryError, eventsError, authError },
    );
  const { data: accountProfile, error: accountProfileError } = user
    ? await supabase
        .from("profiles")
        .select("full_name,avatar_url,role")
        .eq("id", user.id)
        .maybeSingle()
    : { data: null, error: null };
  if (accountProfileError)
    console.error(
      "Unable to load homepage account profile.",
      accountProfileError,
    );
  const accountAvatarUrl = await signedAvatarUrl(
    supabase,
    accountProfile?.avatar_url,
  );
  const storedContent = (settingsRow?.content ||
    {}) as Partial<HomepageContent>;
  const content = {
    ...fallbackContent,
    ...storedContent,
    socialLinks: {
      ...fallbackContent.socialLinks,
      ...storedContent.socialLinks,
    },
    executives: Array.isArray(storedContent.executives)
      ? storedContent.executives
      : fallbackContent.executives,
    values: Array.isArray(storedContent.values)
      ? storedContent.values
      : fallbackContent.values,
    quickLinks: Array.isArray(storedContent.quickLinks)
      ? storedContent.quickLinks
      : fallbackContent.quickLinks,
  };
  const gallery = (galleryData || []) as GalleryItem[];
  const events = (eventsData || []) as EventItem[];
  const { data: identity } = await supabase
    .from("club_identity")
    .select("info")
    .maybeSingle();
  const info: Record<string, string> = identity?.info || {};
  const titleLines = content.heroTitle.split("\n");
  const primaryCtaHref = validLink(content.primaryCtaUrl) || "/signup";

  const seenNavigationHrefs = new Set<string>();
  const navigationLinks = content.quickLinks.flatMap((item) => {
    const href = validLink(item.href);
    const label = item.label.trim();
    if (!href || (href === "#gallery" && !gallery.length)) return [];
    const canonicalHref = href.startsWith("/")
      ? href.replace(/\/+$/, "") || "/"
      : href;
    if (!label || seenNavigationHrefs.has(canonicalHref)) return [];
    seenNavigationHrefs.add(canonicalHref);
    return [
      {
        label: canonicalHref === "/members" ? "Member directory" : label,
        href: canonicalHref,
      },
    ];
  });
  const { data: summary } =
    section === "finances" ? await supabase.rpc("club_totals") : { data: null };
  const pages = [
    ["About us", "about"],
    ["Leadership", "leadership"],
    ["Projects", "projects"],
    ["News & events", "events"],
    ["Club finances", "finances"],
    ["Gallery", "gallery"],
    ["Membership", "membership"],
    ["Contact us", "contact"],
  ];
  const publicNavigationLinks = pages
    .filter(([, key]) => key !== "leadership" || content.executives.length > 0)
    .map(([label, key]) => ({
      label,
      href: "/club/" + key,
      current: section === key,
    }));
  publicNavigationLinks.unshift({
    label: "Home",
    href: "/",
    current: !section,
  });
  const contact = info.email || content.contactEmail;
  const extra = navigationLinks.filter(
    (l) =>
      !l.href.startsWith("#") &&
      !publicNavigationLinks.some((p) => p.href === l.href),
  );
  return (
    <>
      <a className="skip-link" href="#homepage-title">
        Skip to main content
      </a>
      <div
        className={
          section
            ? undefined
            : "flex min-h-screen flex-col supports-[height:100dvh]:min-h-dvh"
        }
      >
        <header className="relative z-10 w-full border-b border-white/15 bg-[#102b3f] text-white">
          <div className="mx-auto flex max-w-7xl items-center gap-4 px-6 py-4 sm:px-6 sm:py-5">
            <Link href="/" className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[#d6bd7a] text-[#e4cf98] serif text-xl">
                {info.crest?.startsWith("https://") ? (
                  <Image
                    alt="Club crest"
                    src={info.crest}
                    width={44}
                    height={44}
                    unoptimized
                  />
                ) : (
                  "IJ"
                )}
              </div>
              <div>
                <div className="serif text-lg leading-tight">
                  Idanre Jubilant Club
                </div>
                <div className="text-[10px] uppercase tracking-[.24em] text-white/85">
                  Together in purpose
                </div>
              </div>
            </Link>
            <div className="ml-auto flex min-w-0 items-center justify-end gap-4">
              <nav
                aria-label="Main navigation"
                className="hidden flex-wrap items-center justify-end gap-4 text-sm text-white lg:flex"
              >
                {publicNavigationLinks.map((item) => (
                  <a
                    key={`${item.label}-${item.href}`}
                    href={item.href}
                    aria-current={item.current ? "page" : undefined}
                    className="relative rounded-sm py-1 transition-colors hover:text-amber-300 aria-[current=page]:text-amber-200 aria-[current=page]:after:absolute aria-[current=page]:after:inset-x-0 aria-[current=page]:after:bottom-0 aria-[current=page]:after:h-0.5 aria-[current=page]:after:rounded-full aria-[current=page]:after:bg-amber-300"
                  >
                    {item.label}
                  </a>
                ))}
              </nav>
              <ResponsiveAccountNavigation
                links={publicNavigationLinks}
                userId={user?.id}
                isAdmin={accountProfile?.role === "admin"}
                name={accountProfile?.full_name || user?.user_metadata?.full_name}
                email={user?.email}
                avatarUrl={accountAvatarUrl}
              />
            </div>
          </div>
        </header>
        {!section && (
          <section
            aria-labelledby="homepage-title"
            className="relative isolate flex w-full flex-auto flex-col justify-center gap-5 overflow-hidden bg-slate-950 px-6 py-[clamp(1.5rem,5dvh,5rem)] text-white"
          >
            <Image
              src={homeHeroImage(content.heroImageUrl)}
              alt=""
              aria-hidden
              fill
              priority
              unoptimized
              sizes="100vw"
              className="object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-900/70 to-slate-950/30" />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/45 via-transparent to-slate-950/35" />
            {content.announcement && (
              <div
                id="announcements"
                role="status"
                className="relative z-10 mx-auto w-full max-w-5xl"
              >
                <div className="rounded-xl border border-amber-300/40 bg-amber-400 px-4 py-3 text-center text-sm font-semibold text-slate-950 shadow-lg">
                  {content.announcement}
                </div>
              </div>
            )}
            <div className="relative mx-auto w-full max-w-7xl">
              <div className="max-w-3xl">
                <div className="mb-6 flex items-center gap-3">
                  <span className="h-px w-12 bg-amber-400" />
                  <span className="text-xs font-bold uppercase tracking-[.24em] text-amber-300">
                    {content.heroTagline}
                  </span>
                </div>
                <h1
                  id="homepage-title"
                  tabIndex={-1}
                  className="serif max-w-3xl text-[clamp(2rem,8.7vw,4.5rem)] leading-[1.08] tracking-tight text-balance drop-shadow-lg md:text-[clamp(3rem,8.8dvh,4.5rem)]"
                >
                  {titleLines.map((line, index) => (
                    <span
                      key={`${line}-${index}`}
                      className={
                        index === titleLines.length - 1
                          ? "text-amber-300 italic"
                          : ""
                      }
                    >
                      {line}
                      {index < titleLines.length - 1 && <br />}
                    </span>
                  ))}
                </h1>
                <p className="mt-5 max-w-2xl text-base leading-relaxed text-pretty sm:text-lg text-white/90 drop-shadow md:text-xl">
                  {content.heroDescription}
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <a
                    href={primaryCtaHref}
                    className="btn border border-amber-300 bg-amber-400 !px-6 !py-3 !text-slate-950 shadow-lg hover:!bg-amber-300"
                  >
                    {content.primaryCtaLabel}
                    <ArrowRight size={17} />
                  </a>
                  <a
                    href={validLink(content.secondaryCtaUrl) || "#heritage"}
                    className="btn border border-white/40 bg-slate-950/35 !px-6 !py-3 !text-white backdrop-blur-sm hover:!bg-white/10"
                  >
                    {content.secondaryCtaLabel}
                  </a>
                </div>
                <div className="mt-7 flex items-center gap-3 text-sm font-medium text-white/80">
                  <Users size={19} className="text-amber-300" />
                  <span>A community connected by purpose</span>
                </div>
              </div>
            </div>
          </section>
        )}
      </div>
      <main id="main-content" tabIndex={-1} className="min-h-screen">
        {section && (
          <div className="bg-[#102b3f] px-6 py-10 text-white">
            <div className="mx-auto max-w-7xl">
              <Link className="text-sm text-amber-200" href="/">
                ← Home
              </Link>
              <h1 id="homepage-title" className="serif mt-3 text-4xl">
                {pages.find(([, key]) => section === key)?.[0]}
              </h1>
            </div>
          </div>
        )}
        {section === "leadership" && !content.executives.length && (
          <p className="mx-auto max-w-5xl p-8">
            Executive profiles have not yet been published.
          </p>
        )}
        {section === "finances" && (
          <section className="mx-auto max-w-5xl space-y-6 px-6 py-14">
            {summary ? (
              <>
                <h2 className="text-xl">
                  Financial Secretary’s report ·{" "}
                  {new Date(summary.published).toLocaleDateString("en-GB", {
                    timeZone: "Africa/Lagos",
                    dateStyle: "long",
                  })}
                </h2>
                <div className="grid gap-4 md:grid-cols-3">
                  {[
                    ["Cash balance", "cash"],
                    ["Invested capital", "invested"],
                    ["Outstanding dues and levies", "outstanding"],
                  ].map(([label, key]) => (
                    <div
                      className="rounded-2xl bg-emerald-950 p-6 text-white"
                      key={key}
                    >
                      {label}
                      <strong className="mt-3 block text-2xl">
                        {Number(summary[key]).toLocaleString("en-NG", {
                          style: "currency",
                          currency: "NGN",
                        })}
                      </strong>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p>No financial summary is currently published.</p>
            )}
            <p>
              Member statements and transactions are available to signed-in club
              members.
            </p>
            <Link
              className="inline-block rounded-xl bg-[#102b3f] p-4 text-white"
              href="/dashboard/finance/members"
            >
              Access member statements →
            </Link>
          </section>
        )}
        {section === "contact" && (
          <section className="mx-auto max-w-3xl space-y-4 px-6 py-12">
            <h2 className="serif text-3xl">Contact the club</h2>
            {contact ? (
              <>
                <a className="underline" href={"mailto:" + contact}>
                  {contact}
                </a>
                <p>
                  Open an email draft for your enquiry. Please leave out
                  personal financial information.
                </p>
                <div className="flex flex-wrap gap-3">
                  {["Membership", "Event enquiry", "Community project"].map(
                    (t) => (
                      <a
                        key={t}
                        href={
                          "mailto:" +
                          contact +
                          "?subject=" +
                          encodeURIComponent(t)
                        }
                        className="btn btn-outline"
                      >
                        {t}
                      </a>
                    ),
                  )}
                </div>
              </>
            ) : (
              <p>
                No public email has been published. Members can submit requests
                through the club office.
              </p>
            )}
            <Link className="btn btn-primary" href="/dashboard/office">
              Member requests
            </Link>
          </section>
        )}
        {section === "membership" && (
          <section className="mx-auto max-w-7xl space-y-3 px-6 pt-12">
            {[
              [
                "How do I apply?",
                "Submit your name and email, choose a password and follow the confirmation instructions.",
              ],
              [
                "When can I access club records?",
                "Your application starts as pending. Sign in to check whether the club has approved it.",
              ],
              [
                "Who can see my payments?",
                "Active members and verified administrators can review the shared ledger. Your directory preferences affect the separate historical archive.",
              ],
            ].map(([q, a]) => (
              <details key={q} className="panel p-5">
                <summary className="cursor-pointer font-semibold">{q}</summary>
                <p className="mt-3">{a}</p>
              </details>
            ))}
          </section>
        )}
        {(!section || section === "about") && (
          <>
            {" "}
            {(info.welcome || info.history) && (
              <section className="mx-auto grid max-w-7xl gap-8 px-6 pt-14 md:grid-cols-2">
                {[
                  ["President’s welcome", info.welcome],
                  ["Club history", info.history],
                ].map(
                  ([title, body]) =>
                    body && (
                      <div key={title}>
                        <h2 className="serif mb-3 text-3xl">{title}</h2>
                        <p className="whitespace-pre-line">{body}</p>
                      </div>
                    ),
                )}
              </section>
            )}
            <section
              id="heritage"
              tabIndex={-1}
              className="mx-auto grid max-w-7xl gap-12 px-6 py-24 md:grid-cols-2 md:items-center"
            >
              <div>
                <div className="eyebrow">Who we are</div>
                <h2 className="serif mt-4 text-4xl leading-tight text-[#102b3f] md:text-5xl">
                  {content.aboutTitle}
                </h2>
              </div>
              <div>
                {content.aboutImageUrl && (
                  <div className="relative mb-6 h-64 overflow-hidden rounded-3xl">
                    {/* Uploaded by a trusted administrator. */}
                    <Image
                      src={content.aboutImageUrl}
                      alt="Idanre Jubilant Club community"
                      fill
                      unoptimized
                      sizes="(min-width: 768px) 50vw, 100vw"
                      className="object-cover"
                    />
                  </div>
                )}
                <p className="text-lg leading-8 text-slate-600">
                  {content.aboutText}
                </p>
              </div>
            </section>
          </>
        )}

        {(!section || section === "projects") && (
          <>
            {" "}
            <section className="relative isolate overflow-hidden bg-slate-900 px-6 py-20 text-white">
              {content.impactImageUrl && (
                <Image
                  src={content.impactImageUrl}
                  alt=""
                  aria-hidden
                  fill
                  unoptimized
                  sizes="100vw"
                  className="object-cover opacity-25"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 to-slate-900/65" />
              <div className="relative mx-auto grid max-w-7xl gap-10 md:grid-cols-2 md:items-center">
                <div>
                  <div className="eyebrow !text-amber-300">Our impact</div>
                  <h2 className="serif mt-4 text-4xl md:text-5xl">
                    {content.impactTitle}
                  </h2>
                </div>
                <p className="text-lg leading-8 text-white/80">
                  {info.impact || content.impactText}
                </p>
              </div>
            </section>
          </>
        )}

        {(!section || section === "leadership") && (
          <>
            {" "}
            {content.executives.length > 0 && (
              <section className="mx-auto max-w-7xl px-6 py-20">
                <div className="text-center">
                  <div className="eyebrow">Leadership</div>
                  <h2 className="serif mt-3 text-4xl text-[#102b3f]">
                    {content.executivesTitle}
                  </h2>
                </div>
                <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  {content.executives.map((person, index) => (
                    <article
                      key={`${person.name}-${index}`}
                      className="panel overflow-hidden"
                    >
                      {person.imageUrl ? (
                        <div className="relative h-56">
                          <Image
                            src={person.imageUrl}
                            alt={person.name}
                            fill
                            unoptimized
                            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
                            className="object-cover"
                          />
                        </div>
                      ) : (
                        <div className="flex h-40 items-center justify-center bg-[#e8f1ec] text-5xl text-[#075e4b]">
                          {person.name.slice(0, 1)}
                        </div>
                      )}
                      <div className="p-5">
                        <div className="font-semibold text-[#102b3f]">
                          {person.name}
                        </div>
                        <div className="mt-1 text-sm text-[#075e4b]">
                          {person.title}
                        </div>
                        {person.bio && (
                          <p className="mt-3 text-sm leading-6 text-slate-500">
                            {person.bio}
                          </p>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        {(!section || section === "about") && (
          <>
            {" "}
            <section id="values" tabIndex={-1} className="bg-white px-6 py-20">
              <div className="mx-auto max-w-7xl">
                <div className="text-center">
                  <div className="eyebrow">What guides us</div>
                  <h2 className="serif mt-3 text-4xl text-[#102b3f]">
                    {content.valuesTitle}
                  </h2>
                </div>
                <div className="mt-12 grid gap-5 md:grid-cols-3">
                  {content.values.map(({ title, text }, index) => {
                    const Icon = values[index % values.length].icon;
                    return (
                      <article
                        key={`${title}-${index}`}
                        className="panel p-7 transition hover:-translate-y-1"
                      >
                        <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                          <Icon size={23} />
                        </div>
                        <h3 className="serif text-2xl text-slate-900">
                          {title}
                        </h3>
                        <p className="mt-3 leading-7 text-slate-600">{text}</p>
                      </article>
                    );
                  })}
                </div>
              </div>
            </section>
          </>
        )}

        {(!section || section === "events") && (
          <>
            {" "}
            <section
              id="events"
              tabIndex={-1}
              className="mx-auto max-w-7xl px-6 py-20"
            >
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <div className="eyebrow">Stay connected</div>
                  <h2 className="serif mt-3 text-4xl text-[#102b3f]">
                    {content.eventsTitle}
                  </h2>
                </div>
                <p className="max-w-lg leading-7 text-slate-600">
                  {content.eventsDescription}
                </p>
              </div>
              {events.length ? (
                <div className="mt-8 grid gap-4 md:grid-cols-3">
                  {events.map((event) => (
                    <article key={event.id} className="panel p-6">
                      <time
                        dateTime={event.event_date}
                        className="text-sm font-medium text-[#075e4b]"
                      >
                        {formatClubEventDateTime(event.event_date)}
                      </time>
                      <h3 className="serif mt-3 text-2xl text-[#102b3f]">
                        {event.title}
                      </h3>
                      <p className="mt-2 text-sm leading-6 text-slate-600">
                        {event.description ||
                          "Members, friends and family are welcome to join us."}
                      </p>
                      <p className="mt-4 text-sm font-medium text-[#075e4b]">
                        {event.venue || "Venue to be announced"}
                      </p>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="panel mt-8 flex items-center gap-5 p-7">
                  <CalendarDays size={26} className="text-[#075e4b]" />
                  <div>
                    <h3 className="serif text-xl">Upcoming club activities</h3>
                    <p className="mt-1 text-sm text-slate-600">
                      New events will be published here as they are announced.
                    </p>
                  </div>
                </div>
              )}
              <div className="mt-6">
                <Link href="/events" className="btn btn-outline min-h-11">
                  See events and RSVP
                  <ArrowRight size={16} />
                </Link>
              </div>
            </section>
          </>
        )}
        {(!section || section === "gallery") && (
          <>
            {(gallery.length > 0 || section === "gallery") && (
              <section
                id="gallery"
                tabIndex={-1}
                className="bg-white px-6 py-20"
              >
                <div className="mx-auto max-w-7xl">
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                    <div>
                      <div className="eyebrow">Life together</div>
                      <h2 className="serif mt-3 text-4xl text-[#102b3f]">
                        {content.galleryTitle}
                      </h2>
                    </div>
                    <p className="max-w-md text-slate-500">
                      {content.galleryDescription}
                    </p>
                  </div>
                  {gallery.length ? (
                    <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {gallery.map((item) => (
                        <article
                          key={item.id}
                          className="group overflow-hidden rounded-2xl bg-[#102b3f]"
                        >
                          <div className="relative aspect-[4/3]">
                            {item.media_type === "video" ? (
                              <video
                                className="h-full w-full object-cover"
                                src={item.media_url}
                                controls
                                preload="metadata"
                                aria-label={item.title}
                              />
                            ) : (
                              <Image
                                src={item.media_url}
                                alt={item.title}
                                fill
                                sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                                className="object-cover transition duration-500 group-hover:scale-105"
                              />
                            )}
                            {item.media_type === "video" && (
                              <span className="pointer-events-none absolute right-3 top-3 rounded-full bg-black/50 p-2 text-white">
                                <Play size={16} />
                              </span>
                            )}
                          </div>
                          <div className="p-4 text-white">
                            <h3 className="font-semibold">{item.title}</h3>
                            {item.caption && (
                              <p className="mt-1 text-sm text-white/60">
                                {item.caption}
                              </p>
                            )}
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <div className="mt-8 rounded-2xl border border-dashed border-slate-300 p-12 text-center text-slate-500">
                      Club photos and videos will appear here.
                    </div>
                  )}
                </div>
              </section>
            )}
          </>
        )}
        {(!section || section === "contact") && (
          <>
            {" "}
            {Object.values(content.socialLinks).some((v) =>
              v?.startsWith("https://"),
            ) && (
              <section
                aria-labelledby="social-title"
                className="bg-[#f7f7f2] px-6 py-14"
              >
                <div className="mx-auto max-w-7xl text-center">
                  <div className="eyebrow">Stay in touch</div>
                  <h2
                    id="social-title"
                    className="serif mt-2 text-3xl text-[#102b3f]"
                  >
                    Connect with our community
                  </h2>
                  <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-slate-600">
                    Follow Idanre Jubilant Club for community news, events and
                    updates.
                  </p>
                  <nav
                    aria-label="Follow Idanre Jubilant Club"
                    className="mt-7 flex flex-wrap items-center justify-center gap-3"
                  >
                    {socialLinks.map(({ label, key }) => {
                      const href = content.socialLinks?.[key];
                      return href && /^https:\/\//i.test(href) ? (
                        <a
                          key={key}
                          aria-label={`Follow us on ${label}`}
                          title={label}
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex h-12 w-12 items-center justify-center rounded-full border border-slate-200 bg-white text-[#102b3f] shadow-sm transition hover:-translate-y-0.5 hover:border-amber-400 hover:bg-amber-50 hover:text-[#075e4b]"
                        >
                          <SocialBrandIcon brand={key} className="h-5 w-5" />
                        </a>
                      ) : null;
                    })}
                  </nav>
                </div>
              </section>
            )}
          </>
        )}
        {(!section || section === "membership") && (
          <>
            {" "}
            <section className="mx-auto max-w-7xl px-6 py-16" id="membership">
              <div className="eyebrow">Membership</div>
              <h2 className="serif my-4 text-4xl">Join the club</h2>
              <p className="max-w-2xl whitespace-pre-line">
                {info.rules ||
                  "Apply with your name and email. The club reviews applications before granting full access. Approved members can RSVP to events, follow projects and review the shared financial ledger."}
              </p>
              <div className="mt-5 flex flex-wrap gap-5">
                <Link className="btn btn-primary" href="/signup">
                  Apply for membership
                </Link>
                <Link className="btn btn-outline" href="/privacy">
                  Privacy & membership
                </Link>
                {info.email && (
                  <a className="btn btn-outline" href={"mailto:" + info.email}>
                    {info.email}
                  </a>
                )}
              </div>
            </section>
          </>
        )}
      </main>
      <footer className="bg-slate-950 px-6 py-8 text-white/65">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-5 text-sm md:flex-row md:items-center">
          <div>
            <span className="serif text-white">Idanre Jubilant Club</span>
            <p className="mt-1 text-xs">
              Member portal · Events · Club finances
            </p>
            {contact && (
              <a
                className="mt-2 inline-block text-xs hover:text-white"
                href={`mailto:${contact}`}
              >
                {contact}
              </a>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <nav aria-label="Social media" className="flex items-center gap-4">
              {socialLinks.map(({ label, key }) => {
                const href = content.socialLinks?.[key];
                return href && /^https:\/\//i.test(href) ? (
                  <a
                    key={label}
                    aria-label={label}
                    title={label}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10 hover:text-amber-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
                  >
                    <SocialBrandIcon
                      brand={key}
                      className="h-[18px] w-[18px]"
                    />
                  </a>
                ) : null;
              })}
            </nav>
            <nav
              aria-label="Footer navigation"
              className="flex flex-wrap items-center gap-4"
            >
              {[...publicNavigationLinks, ...extra].map((item, index) => (
                <a
                  key={`footer-${index}`}
                  href={item.href}
                  className="hover:text-white"
                >
                  {item.label}
                </a>
              ))}
              <Link href="/privacy">Privacy</Link>
              <Link href="/login" className="hover:text-amber-300">
                Member sign in
              </Link>
            </nav>
          </div>
          <span>© {new Date().getFullYear()} Idanre Jubilant Club</span>
        </div>
      </footer>
    </>
  );
}
