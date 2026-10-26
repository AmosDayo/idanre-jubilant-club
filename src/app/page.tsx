import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ShieldCheck, Users, Handshake, CalendarDays, Landmark, Github, Linkedin, Twitter, MessageCircle } from "lucide-react";

const values = [
  { icon: Handshake, title: "Unity & Fellowship", text: "A lasting bond built on friendship, shared heritage and mutual support." },
  { icon: Landmark, title: "Service & Legacy", text: "Turning collective goodwill into meaningful impact for our community." },
  { icon: ShieldCheck, title: "Trust & Accountability", text: "A culture of transparency, responsibility and respect for every member." }
];

const socialLinks = [
  { label: "X", href: process.env.NEXT_PUBLIC_SOCIAL_X_URL, Icon: Twitter },
  { label: "GitHub", href: process.env.NEXT_PUBLIC_SOCIAL_GITHUB_URL, Icon: Github },
  { label: "LinkedIn", href: process.env.NEXT_PUBLIC_SOCIAL_LINKEDIN_URL, Icon: Linkedin },
  { label: "Discord", href: process.env.NEXT_PUBLIC_SOCIAL_DISCORD_URL, Icon: MessageCircle }
];

export default function Home() {
  return <main className="min-h-screen">
    <header className="absolute z-10 w-full border-b border-white/15 text-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4 sm:px-6 sm:py-5">
        <Link href="/" className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[#d6bd7a] text-[#e4cf98] serif text-xl">IJ</div>
          <div><div className="serif text-lg leading-tight">Idanre Jubilant Club</div><div className="text-[10px] uppercase tracking-[.24em] text-white/60">Together in purpose</div></div>
        </Link>
        <nav className="hidden items-center gap-8 text-sm text-white/80 md:flex"><a href="#heritage" className="hover:text-white">Our Heritage</a><a href="#values" className="hover:text-white">Our Values</a><a href="#events" className="hover:text-white">Events</a></nav>
        <div className="flex gap-2"><Link className="btn btn-outline !border-white/30 !bg-white/5 !px-3 !py-2 !text-sm !text-white sm:!px-4 sm:!py-3" href="/login">Sign in</Link><Link className="btn !bg-[#d4b66e] !px-3 !py-2 !text-sm !text-[#142d37] sm:!px-4 sm:!py-3" href="/signup"><span className="sm:hidden">Join us</span><span className="hidden sm:inline">Membership inquiry</span><ArrowRight size={16}/></Link></div>
      </div>
      <nav aria-label="Mobile navigation" className="flex items-center justify-center gap-6 border-t border-white/10 px-4 py-3 text-xs text-white/75 md:hidden">
        <a href="#heritage" className="hover:text-white">Heritage</a><a href="#values" className="hover:text-white">Values</a><a href="#events" className="hover:text-white">Events</a>
      </nav>
    </header>

    <section className="relative flex min-h-[690px] items-center overflow-hidden bg-[#102b3f] px-6 pb-20 pt-32 text-white">
      <div className="absolute inset-0 opacity-30" style={{backgroundImage:"radial-gradient(ellipse at 75% 35%, #1e8064 0%, transparent 42%), linear-gradient(120deg, transparent 45%, #071a28 100%)"}} />
      <div className="absolute -right-28 top-40 h-[500px] w-[500px] rounded-full border border-[#d4b66e]/25"/><div className="absolute -right-12 top-56 h-[370px] w-[370px] rounded-full border border-[#d4b66e]/20"/>
      <div className="relative mx-auto grid w-full max-w-7xl items-center gap-14 md:grid-cols-[1.1fr_.9fr]">
        <div><div className="mb-6 flex items-center gap-3"><span className="h-px w-12 bg-[#d4b66e]"/><span className="eyebrow !text-[#e0c77f]">Heritage · Fellowship · Progress</span></div>
          <h1 className="serif max-w-3xl text-5xl leading-[1.08] tracking-tight md:text-7xl">A shared heritage.<br/><span className="text-[#d8bd76] italic">A lasting legacy.</span></h1>
          <p className="mt-7 max-w-xl text-lg leading-8 text-white/70">Welcome to the digital home of Idanre Jubilant Club — where enduring friendships, community pride and collective purpose come together.</p>
          <div className="mt-9 flex flex-wrap gap-4"><Link href="/signup" className="btn !bg-[#d4b66e] !px-6 !py-3 !text-[#102b3f]">Explore membership <ArrowRight size={17}/></Link><a href="#heritage" className="btn !border !border-white/25 !px-6 !py-3 !text-white">Discover our story</a></div>
          <div className="mt-12 flex items-center gap-4 text-sm text-white/60"><div className="flex -space-x-2"><span className="h-8 w-8 rounded-full border-2 border-[#102b3f] bg-[#477d6c]"/><span className="h-8 w-8 rounded-full border-2 border-[#102b3f] bg-[#c6a45b]"/><span className="h-8 w-8 rounded-full border-2 border-[#102b3f] bg-[#d8e0d6]"/></div><span>A community connected by purpose</span></div>
        </div>
        <div className="relative hidden md:block"><div className="relative ml-auto max-w-md rounded-[190px_190px_24px_24px] border border-[#d4b66e]/50 p-3"><div className="flex h-[430px] items-end overflow-hidden rounded-[180px_180px_16px_16px] bg-gradient-to-b from-[#477d6c] via-[#1c584a] to-[#0a332b] p-8"><div className="w-full border-t border-[#d4b66e]/50 pt-5"><div className="eyebrow !text-[#e0c77f]">Our shared commitment</div><p className="serif mt-2 text-3xl">Stronger, together.</p></div></div></div><div className="absolute -bottom-6 -left-2 rounded-xl border border-white/10 bg-[#183a4c] p-5 shadow-2xl"><Users className="mb-2 text-[#d4b66e]"/><p className="serif text-xl">One community</p><p className="mt-1 text-xs text-white/55">Many hands. One purpose.</p></div></div>
      </div>
    </section>

    <section aria-label="Community gathering" className="mx-auto max-w-7xl px-6 pt-16">
      <div className="relative h-64 overflow-hidden rounded-3xl md:h-96">
        <Image src="https://images.unsplash.com/photo-1528605248644-14dd04022da1?auto=format&fit=crop&w=1800&q=85" alt="Friends gathering around a table and sharing a meal" fill sizes="(min-width: 1280px) 1216px, 100vw" className="object-cover" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#102b3f]/80 via-[#102b3f]/20 to-transparent" />
        <p className="serif absolute bottom-7 left-7 max-w-md text-3xl text-white md:bottom-10 md:left-10 md:text-4xl">Friendship that brings us forward.</p>
      </div>
    </section>
    <section id="heritage" className="mx-auto grid max-w-7xl gap-12 px-6 py-24 md:grid-cols-2 md:items-center">
      <div><div className="eyebrow">Who we are</div><h2 className="serif mt-4 text-4xl leading-tight text-[#102b3f] md:text-5xl">Rooted in friendship.<br/>Guided by purpose.</h2></div>
      <div><p className="text-lg leading-8 text-slate-600">Idanre Jubilant Club brings people together through shared roots, mutual encouragement and a commitment to collective progress. This portal is designed to make club life easier to navigate — from membership information and contributions to responsibilities and upcoming gatherings.</p><p className="mt-4 text-sm leading-7 text-slate-500">Replace this introductory copy with the club’s approved history, founding date, vision and mission before launch.</p></div>
    </section>

    <section id="values" className="bg-white px-6 py-20"><div className="mx-auto max-w-7xl"><div className="text-center"><div className="eyebrow">What guides us</div><h2 className="serif mt-3 text-4xl text-[#102b3f]">The values we share</h2></div><div className="mt-12 grid gap-5 md:grid-cols-3">{values.map(({icon:Icon,title,text})=><article key={title} className="panel p-7 transition hover:-translate-y-1"><div className="mb-6 flex h-12 w-12 items-center justify-center rounded-xl bg-[#e8f1ec] text-[#075e4b]"><Icon size={23}/></div><h3 className="serif text-2xl text-[#102b3f]">{title}</h3><p className="mt-3 leading-7 text-slate-600">{text}</p></article>)}</div></div></section>

    <section id="events" className="mx-auto grid max-w-7xl gap-8 px-6 py-20 md:grid-cols-[1fr_1fr] md:items-center"><div><div className="eyebrow">Stay connected</div><h2 className="serif mt-3 text-4xl text-[#102b3f]">Make room for what matters.</h2><p className="mt-4 max-w-lg leading-7 text-slate-600">Club meetings, community initiatives and social gatherings help keep our relationships strong. Members can sign in to see their personal action items and club updates.</p></div><div className="panel flex items-center gap-5 p-7"><div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#e8f1ec] text-[#075e4b]"><CalendarDays size={26}/></div><div><h3 className="serif text-xl">Upcoming club activities</h3><p className="mt-1 text-sm leading-6 text-slate-500">The latest confirmed dates and venues will appear in the member portal.</p></div><Link href="/login" className="ml-auto text-[#075e4b]"><ArrowRight/></Link></div></section>
    <footer className="bg-[#102b3f] px-6 py-8 text-white/60"><div className="mx-auto flex max-w-7xl flex-col justify-between gap-5 text-sm md:flex-row md:items-center"><div><span className="serif text-white">Idanre Jubilant Club</span><p className="mt-1 text-xs">Private membership information. Shared purpose.</p></div>{socialLinks.some(({href})=>href)&&<nav aria-label="Social media" className="flex items-center gap-4">{socialLinks.map(({label,href,Icon})=>href&&<a key={label} aria-label={label} title={label} href={href} target="_blank" rel="noopener noreferrer"><Icon size={18}/></a>)}</nav>}<span>© {new Date().getFullYear()} Idanre Jubilant Club</span></div></footer>
  </main>;
}
