import { SiteText } from "@/components/SiteLanguage";
import { homeHeroImage } from "@/lib/homeHero";
import Link from "next/link";
import ClubMark from "@/components/ClubMark";
import {InstallAppLink} from "@/components/InstallClubApp";
import Image from "next/image";
import {
  ArrowRight,
  ShieldCheck,
  Users,
  Handshake,
  Landmark,
  Play,
  CalendarDays,
  ArrowUpRight,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import ResponsiveAccountNavigation from "@/components/ResponsiveAccountNavigation";
import PublicContactIconLink from "@/components/PublicContactIconLink";
import PublicNavigationDisclosure from "@/components/PublicNavigationDisclosure";
import { publicNavDetails } from "@/components/public-nav-details";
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

const socialLinks: Array<{ label: string; key: SocialKey; hosts: string[] }> = [
  { label: "Facebook", key: "facebook", hosts: ["facebook.com", "fb.com", "fb.me"] },
  { label: "X", key: "x", hosts: ["x.com", "twitter.com"] },
  { label: "Instagram", key: "instagram", hosts: ["instagram.com"] },
  { label: "WhatsApp", key: "whatsapp", hosts: ["whatsapp.com", "wa.me"] },
  { label: "LinkedIn", key: "linkedin", hosts: ["linkedin.com"] },
  { label: "YouTube", key: "youtube", hosts: ["youtube.com", "youtu.be"] },
];

function findSocialPlatform(href: string) {
  if (!/^https:\/\//i.test(href)) return undefined;
  try {
    const hostname = new URL(href).hostname.toLowerCase();
    return socialLinks.find(({ hosts }) => hosts.some(host => hostname === host || hostname.endsWith("." + host)));
  } catch {
    return undefined;
  }
}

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
  const now = new Date().toISOString();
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
      .limit(section === "events" ? 24 : 3),
    supabase.auth.getUser(),
  ]);
  if (settingsError || galleryError || eventsError || (authError && authError.name !== "AuthSessionMissingError"))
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
  const [{data:approvedLeadership,error:leadershipError},{data:publishedStories,error:storiesError}]=await Promise.all([
    supabase.rpc("club_published_leadership"),
    supabase.from("club_public_stories").select("id,kind,title,category,summary,body,image_url,project_status,published_at").not("published_at","is",null).lte("published_at",now).order("published_at",{ascending:false}).limit(section?100:12)
  ]);
  if(leadershipError||storiesError) console.error("Public editorial content unavailable",{leadershipError,storiesError});
  content.executives=Array.isArray(approvedLeadership)?approvedLeadership:[];
  const stories=(publishedStories||[]) as {id:string;kind:string;title:string;category:string;summary:string;body:string;image_url:string;project_status:string;published_at:string}[];
  const gallery = (galleryData || []) as GalleryItem[];
  const events = (eventsData || []) as EventItem[];
  const {data:pastEventsData}=section==="events"?await supabase.from("events").select("id,title,description,event_date,venue").is("cancelled_at",null).lt("event_date",now).order("event_date",{ascending:false}).limit(24):{data:[]};
  const pastEvents=(pastEventsData||[]) as EventItem[];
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
    ["Community impact", "projects"],
    ["News & events", "events"],
    ["Club finances", "finances"],
    ["Gallery", "gallery"],
    ["Membership", "membership"],
    ["Contact us", "contact"],
  ];
  const publicNavigationLinks = pages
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
  const contact = (info.email || content.contactEmail).trim();
  const configuredSocialLinks = socialLinks.flatMap(({ label, key }) => {
    const href = content.socialLinks[key]?.trim();
    return href && /^https:\/\//i.test(href) ? [{ label, key, href }] : [];
  });
  const socialShortcutLinks = navigationLinks.flatMap(({ href }) => {
    const platform = findSocialPlatform(href);
    return platform ? [{ label: platform.label, key: platform.key, href }] : [];
  });
  const socialDestinations = Array.from(new Map(
    [...socialShortcutLinks, ...configuredSocialLinks].map(item => [item.href, item]),
  ).values());
  const socialHrefs = new Set(socialDestinations.map(({ href }) => href));
  const extra = navigationLinks.filter(
    (l) =>
      !l.href.startsWith("#") &&
      !socialHrefs.has(l.href) &&
      !publicNavigationLinks.some((p) => p.href === l.href),
  );
  return (
    <div className="public-site">
      <a className="skip-link" href={section ? "#main-content" : "#homepage-title"}>
        <SiteText>Skip to main content</SiteText>
      </a>
      <header className="public-header public-premium-header w-full text-white">
          <div className="public-header-inner public-header-single-row mx-auto">
            <Link href="/" className="public-brand flex items-center gap-3">
              <div className="club-brand-frame"><ClubMark size={64}/></div>
              <div>
                <div className="serif text-lg leading-tight">
                  Idanre Jubilant Club
                </div>
                <div className="text-[10px] uppercase tracking-[.24em] text-white/85">
                  Together in purpose
                </div>
              </div>
            </Link>
            <nav aria-label="Main navigation" className="public-desktop-nav">
                <Link href="/" aria-current={!section?"page":undefined}><SiteText>Home</SiteText></Link>
                {[
                  ["Discover",["about","leadership","projects"]],
                  ["Explore",["events","gallery","finances"]],
                ].map(([label, keys]) => (
                  <PublicNavigationDisclosure key={label as string} label={label as string} active={(keys as string[]).includes(section || "")}>
                    <div className="public-nav-popover">
                      {publicNavigationLinks
                        .filter((item) => (keys as string[]).some((key) => item.href === "/club/" + key))
                        .map((item) => {
                          const details = publicNavDetails(item.href);
                          const Icon = details.icon;
                          return <Link key={item.href} href={item.href} aria-current={item.current ? "page" : undefined}>
                            <span className="public-nav-item-icon"><Icon size={20} aria-hidden="true"/></span>
                            <span className="public-nav-item-copy"><strong><SiteText>{item.label}</SiteText></strong><small><SiteText>{details.description}</SiteText></small></span>
                            <ArrowUpRight className="public-nav-item-arrow" size={15} aria-hidden="true"/>
                          </Link>;
                        })}
                    </div>
                  </PublicNavigationDisclosure>
                ))}
                <Link href="/club/membership" aria-current={section==="membership"?"page":undefined}><SiteText>Membership</SiteText></Link>
                <Link href="/club/contact" aria-current={section==="contact"?"page":undefined}><SiteText>Contact</SiteText></Link>
            </nav>
            <div className="public-header-actions">
              {!user?.id && <Link className="public-nav-cta" href="/signup">
                <SiteText>Apply for membership</SiteText><ArrowRight size={16} aria-hidden="true"/>
              </Link>}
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
        <div className={section ? undefined : "public-home-top"}>
        {!section && (
          <section
            aria-labelledby="homepage-title"
            className="public-hero relative isolate flex w-full flex-col justify-center gap-5 overflow-hidden bg-slate-950 text-white"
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
                  className="public-hero-title serif max-w-3xl leading-[1.08] tracking-tight text-balance"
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
                <div className="mt-3"><InstallAppLink className="public-install-hero"/></div>
                <div className="mt-7 flex items-center gap-3 text-sm font-medium text-white/80">
                  <Users size={19} className="text-amber-300" />
                  <span>A community connected by purpose</span>
                </div>
              </div>
            </div>
          </section>
        )}
      </div>
      <main id="main-content" tabIndex={-1} className={section ? "public-main public-inner-page" : "public-main"}>
        {section && (
          <div className="public-page-heading bg-[#102b3f] text-white">
            <div className="public-content-width">
              <Link className="public-back-link" href="/">
                ← Home
              </Link>
              <h1 id="homepage-title" className="serif mt-3 text-4xl">
                {pages.find(([, key]) => section === key)?.[0]}
              </h1>
              <p className="public-page-intro">{({about:"Our story, values and shared purpose.",leadership:"Meet the club’s published executive team.",projects:"Fellowship and service in action.",events:"Discover upcoming gatherings and recent club activities.",gallery:"Explore published club photos and videos.",finances:"Approved public financial summaries.",membership:"Learn how to apply and what to expect.",contact:"Connect with the club."} as Record<string,string>)[section]}</p>
            </div>
          </div>
        )}
        {section === "leadership" && !content.executives.length && (
          <section aria-labelledby="leadership-status" className="public-content-width public-status-section">
            <div className="public-info-card">
              <Users size={24} aria-hidden="true" />
              <div>
                <h2 id="leadership-status">Executive profiles</h2>
                <p>Executive profiles have not yet been published.</p>
              </div>
            </div>
          </section>
        )}
        {section === "finances" && (
          <section aria-label="Club financial reporting" className="public-content-width public-status-section">
            <div className="public-finance-layout">
              {summary ? (
                <div className="public-finance-summary">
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
                        <strong className="mt-3 block break-words text-xl tabular-nums sm:text-2xl">
                          {Number(summary[key]).toLocaleString("en-NG", {
                            style: "currency",
                            currency: "NGN",
                          })}
                        </strong>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="public-info-card">
                  <Landmark size={24} aria-hidden="true" />
                  <div>
                    <h2>Public financial summary</h2>
                    <p>No financial summary is currently published.</p>
                  </div>
                </div>
              )}
              <div className="public-info-card public-member-access">
                <ShieldCheck size={24} aria-hidden="true" />
                <div>
                  <h2>Member statements</h2>
                  <p>Statements and transactions are available to signed-in club members.</p>
                  <Link className="btn btn-primary" href="/dashboard/finance/members">
                    Access member statements <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
          </section>
        )}
        {section === "contact" && (
          <section aria-labelledby="public-contact-title" className="public-content-width public-status-section">
            <div className="public-info-card">
              <Handshake size={24} aria-hidden="true" />
              <div className="public-contact-copy">
                <h2 id="public-contact-title">Contact the club</h2>
                {contact ? (
                  <>
                    <PublicContactIconLink email={contact} />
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
                  Member requests <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
            </div>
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

        {(!section||section==="projects"||section==="events")&&["Project","News"].filter(kind=>!section||(section==="projects"?kind==="Project":kind==="News")).map(kind=>{
          const items=stories.filter(story=>story.kind===kind).slice(0,section?100:3);
          if(!items.length&&!section)return null;
          return <section key={kind} className="public-editorial-section mx-auto max-w-7xl px-6 py-12"><div className="eyebrow">{kind==="News"?"Club updates":"Community impact"}</div><h2 className="serif text-3xl mt-2">{kind==="News"?"Latest news":"Published projects"}</h2>{items.length?<div className="public-editorial-grid">{items.map(story=><article className="panel overflow-hidden" key={story.id}>{story.image_url&&<div className="relative aspect-video"><Image src={story.image_url} alt="" fill unoptimized sizes="(min-width:768px) 33vw,100vw" className="object-cover"/></div>}<div className="public-editorial-copy"><div className="text-xs font-medium text-[#075e4b]">{story.category}{story.project_status&&" · "+story.project_status}</div><h3 className="text-xl font-semibold mt-2">{story.title}</h3><time className="text-xs text-slate-500" dateTime={story.published_at}>{new Date(story.published_at).toLocaleDateString("en-GB",{dateStyle:"long",timeZone:"Africa/Lagos"})}</time><p className="mt-3 text-sm leading-6">{story.summary}</p>{story.body&&<details className="mt-3"><summary className="font-semibold text-sm text-[#075e4b]">Read more</summary><p className="mt-3 whitespace-pre-wrap text-sm leading-7">{story.body}</p></details>}</div></article>)}</div>:<p className="mt-4 text-sm text-slate-600">No {kind==="News"?"public news articles":"public project updates"} have been published yet.</p>}</section>
        })}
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
                <div className="public-leadership-grid mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  {content.executives.slice(0,section?100:4).map((person, index) => (
                    <article
                      key={`${person.name}-${index}`}
                      className="panel overflow-hidden"
                    >
                      {person.imageUrl ? (
                        <div className="relative aspect-[4/3]">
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
                        <div className="flex aspect-[4/3] items-center justify-center bg-[#e8f1ec] text-5xl text-[#075e4b]">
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

        {((!section && events.length>0) || section === "events") && (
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
                <div className="mt-8 grid grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))] gap-4">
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
                          "Event details will be updated when available."}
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
              {section==="events" && pastEvents.length>0 && <section className="public-past-events"><h2>Past events</h2><div className="public-event-grid">{pastEvents.map(event=><article key={event.id} className="panel"><time dateTime={event.event_date}>{formatClubEventDateTime(event.event_date)}</time><h3>{event.title}</h3>{event.venue&&<p>{event.venue}</p>}{event.description&&<p>{event.description}</p>}</article>)}</div></section>}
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
                    <div className="public-gallery-grid mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
                              <a className="block h-full w-full" href={validLink(item.media_url)||undefined} target="_blank" rel="noopener noreferrer" aria-label={"Open photo: "+item.title}><Image
                                src={item.media_url}
                                alt={item.title}
                                fill
                                sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                                className="object-cover transition duration-500 group-hover:scale-105"
                              /></a>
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
        {section === "contact" && (
          <>
            {" "}
            {socialDestinations.length > 0 && (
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
                    {socialDestinations.map(({ label, key, href }) => (
                      <PublicContactIconLink key={href} brand={key} href={href} label={`Idanre Jubilant Club on ${label}`} />
                    ))}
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
              {section==="membership"&&<ol className="public-application-steps">{["Submit your application","Confirm your email","Await club review","Access your member workspace after approval"].map((step,i)=><li key={step}><span>{i+1}</span>{step}</li>)}</ol>}
              <div className="mt-5 flex flex-wrap gap-3">
                <Link className="btn btn-primary" href="/signup">
                  Apply for membership
                </Link>
                <Link className="btn btn-outline" href="/privacy">
                  Privacy & membership
                </Link>
                {section==="membership"&&<Link className="btn btn-outline" href="/application-status">Check application status</Link>}
                {contact && <PublicContactIconLink email={contact} />}
              </div>
            </section>
          </>
        )}
        {section === "membership" && (
          <section aria-labelledby="public-membership-faq" className="mx-auto max-w-7xl space-y-3 px-6 pb-12">
            <h2 id="public-membership-faq" className="serif text-3xl">Frequently asked questions</h2>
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
                <summary className="public-faq-question cursor-pointer font-semibold">{q}</summary>
                <p className="mt-3">{a}</p>
              </details>
            ))}
          </section>
        )}
      </main>
      <footer className="public-footer">
        <div className="public-footer-grid">
          <div className="public-footer-brand">
            <Link href="/" className="serif public-footer-wordmark"><ClubMark size={44}/><span>Idanre Jubilant Club</span></Link>
            <p>Heritage, fellowship and service.</p>
            {info.crest?.startsWith("https://") && <div className="public-official-crest"><Image src={info.crest} alt="Club crest" width={44} height={44} unoptimized/><span><SiteText>Club crest</SiteText></span></div>}
            {section !== "contact" && (contact || socialDestinations.length > 0) && (
              <nav aria-label="Email and social media" className="public-socials">
                {contact && <PublicContactIconLink email={contact} />}
                {socialDestinations.map(({ label, key, href }) => (
                  <PublicContactIconLink key={href} brand={key} href={href} label={`Idanre Jubilant Club on ${label}`} />
                ))}
              </nav>
            )}
          </div>
          <nav aria-label="Discover the club"><h2><SiteText>Discover</SiteText></h2>{publicNavigationLinks.filter(item=>["/club/about","/club/leadership","/club/projects","/club/events","/club/gallery","/club/finances"].includes(item.href)).map(item=><Link key={item.href} href={item.href}><SiteText>{item.label}</SiteText></Link>)}</nav>
          <nav aria-label="Membership and support"><h2><SiteText>Membership</SiteText></h2><Link href="/club/membership"><SiteText>Membership information</SiteText></Link><Link href="/signup"><SiteText>Apply for membership</SiteText></Link><Link href="/login"><SiteText>Member sign in</SiteText></Link><Link href="/club/contact"><SiteText>Contact us</SiteText></Link><Link href="/privacy"><SiteText>Privacy policy</SiteText></Link><Link href="/help/accessibility"><SiteText>Accessibility</SiteText></Link><a href="/ijc-public-guide.html"><SiteText>Public help guide</SiteText></a><InstallAppLink className="public-install-footer"/>{extra.filter(item=>!["/","/signup","/login","/privacy","/club/membership","/club/contact","/help/accessibility","/install","/ijc-public-guide.html"].includes(item.href)).map(item=><a key={item.href} href={item.href}>{item.label}</a>)}</nav>
        </div><div className="public-footer-bottom">© {new Date().getFullYear()} Idanre Jubilant Club</div>
      </footer>
    </div>
  );
}
