"use client";
import { createClient } from "@/lib/supabase/client";
import { isTransientRefresh } from "@/lib/refresh-errors";
import { signedAvatarUrl } from "@/lib/supabase/avatars";
import Link from "next/link";
import ClubMark from "@/components/ClubMark";
import { useSiteLanguage } from "@/components/SiteLanguage";
import { financeOperationsAccess } from "@/lib/finance-operations";
import { electionView } from "@/lib/election-views";
import { siteLabel } from "@/lib/site-language";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { displayClubPosition } from "@/lib/club-position";
import "./portal-navigation.css";
import {
  House,
  Wallet,
  Moon,
  Sun,
  Search,
  Users,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  CalendarDays,
  Vote,
  HeartHandshake,
  FolderOpen,
  Settings,
  UserRound,
  Accessibility,
  ChartColumn,
  BookOpen,
  Receipt,
  ChartPie,
  Landmark,
  FileText,
  ScrollText,
  MessagesSquare,
  ClipboardList,
  Briefcase,
  UserCog,
  ShieldCheck,
  Image as Photo,
  Inbox,
  SlidersHorizontal,
  History,
  FilePenLine,
  Contact,
  PartyPopper,
  HandCoins,
  Newspaper,
  UsersRound,
  ClipboardCheck,
  type LucideIcon,
  Bell,
  ChevronDown,
  X,
  Sparkles,
  ChevronRight,
  Globe2,
} from "lucide-react";
import { useUnreadNotificationCount } from "@/hooks/useUnreadNotificationCount";
import SignOutButton from "./SignOutButton";

const office = "/dashboard/office",
  finance = "/dashboard/finance";
const icons: Record<string, LucideIcon> = {
  Finances: Wallet,
  Membership: Users,
  Activities: CalendarDays,
  Elections: Vote,
  Welfare: HeartHandshake,
  Documents: FolderOpen,
  Administration: Settings,
  "My account": UserRound,
  Overview: ChartColumn,
  Statements: BookOpen,
  Transactions: Receipt,
  Investments: Landmark,
  Reports: ChartPie,
  Directory: Contact,
  Accountability: ClipboardList,
  Celebrations: PartyPopper,
  Meetings: MessagesSquare,
  Events: CalendarDays,
  Announcements: Newspaper,
  Projects: Briefcase,
  Voting: Vote,
  Nominations: ClipboardList,
  Polls: ClipboardCheck,
  Results: History,
  "Welfare fund": HandCoins,
  "Requests & history": HeartHandshake,
  "Document library": FolderOpen,
  Constitution: ScrollText,
  Applications: Inbox,
  "Manage members": UserCog,
  "My finances": Wallet,
  "Finance operations": Wallet,
  "Roles & permissions": ShieldCheck,
  "Executive Officers": UsersRound,
  "Manage events": CalendarDays,
  Communications: MessagesSquare,
  "Manage documents": FileText,
  "Secretary access": Wallet,
  "Audit trail": History,
  "Test Mode": ShieldCheck,
  "Club details": SlidersHorizontal,
  "Content management": FilePenLine,
  Media: Photo,
  "Post entries": Receipt,
  "Manage finances": Wallet,
  Refunds: HandCoins,
  "Billing schedules": HandCoins,
  "Review & submit payments": Receipt,
  Billing: HandCoins,
  "Expense approvals": ClipboardCheck,
  Profile: UserRound,
  Settings: Settings,
  "Club office": Briefcase,
  Notifications: Bell,
  Leadership: UsersRound,
  "Club finances": Wallet,
  "Payment submissions": Receipt,
  "Review payments": Receipt,
  "Submit & track payments": Receipt,
  "Review pending payments": ClipboardCheck,
  "Club operations": Briefcase,
  "Elections & governance": Vote,
  "Document centre": FolderOpen,
  "Membership administration": UserCog,
  "Financial administration": Landmark,
  "Website & content": Globe2,
  "Communications & resources": MessagesSquare,
  "Knowledge & automation": Settings,
  "Financial overview": ChartColumn,
  "Member statements": BookOpen,
  "Dues": HandCoins,
  "Outstanding balances": Receipt,
  "Member directory": Contact,
  "Birthdays & celebrations": PartyPopper,
  "Meetings & minutes": MessagesSquare,
  "Advisory polls": ClipboardCheck,
  "Knowledge Centre": Sparkles,
  "Ask Jubilant": Sparkles,
  "Membership management": UserCog,
  "Member finances": BookOpen,
  "Financial management": Wallet,
  "Financial ledger": Receipt,
  "Leadership & governance": ShieldCheck,
  "Elections & voting": Vote,
  "Website management": Globe2,
  "System management": Settings,
  "My Account": UserRound,
  "My responsibilities": ClipboardList,
  "Notification preferences": Bell,
  "Help": BookOpen,
  Accessibility,
  Payments: Receipt,
};
export default function PortalNav(props: { admin?: boolean; userId?: string }) {
  return <Suspense fallback={null}><PortalNavigation {...props}/></Suspense>;
}
function PortalNavigation({ admin = false, userId }: { admin?: boolean; userId?: string }) {
  const language = useSiteLanguage();
  const local = (text: string) => siteLabel(text, language);
  const path = usePathname(), params = useSearchParams(), router = useRouter();
  const [accountId, setAccountId] = useState(userId || "");
  const unread = useUnreadNotificationCount(accountId || undefined);
  const [position, setPosition] = useState<string | null>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const mobileMenu = useRef<HTMLButtonElement>(null);
  const mobileDock = useRef<HTMLElement>(null);
  const [dockHost,setDockHost] = useState<HTMLElement|null>(null);
  useEffect(()=>{setDockHost(document.getElementById("ijc-mobile-dock-host"));},[]);
  // The actual dock is portaled outside the page scroller; its size controls auxiliary overlays.
  useEffect(() => {
    const dock=mobileDock.current;
    if(!dockHost||!dock)return;
    const root=document.documentElement;
    root.dataset.ijcPortalShell="true";
    const viewport=window.visualViewport;
    const fitViewport=()=>{
      if(viewport&&Math.abs(viewport.scale-1)<0.01&&viewport.height<window.innerHeight-100){
        root.style.setProperty("--ijc-visible-height",`${Math.floor(viewport.height)}px`);
        root.style.setProperty("--ijc-visible-top",`${Math.max(0,viewport.offsetTop)}px`);
      }else{root.style.removeProperty("--ijc-visible-height");root.style.removeProperty("--ijc-visible-top");}
    };
    fitViewport();viewport?.addEventListener("resize",fitViewport);viewport?.addEventListener("scroll",fitViewport);
    const cleanup=()=>{delete root.dataset.ijcPortalShell;root.style.removeProperty("--portal-dock-height");root.style.removeProperty("--ijc-visible-height");root.style.removeProperty("--ijc-visible-top");viewport?.removeEventListener("resize",fitViewport);viewport?.removeEventListener("scroll",fitViewport);};
    const measure=()=>{
      const height=Math.ceil(dock.getBoundingClientRect().height);
      if(height>0)root.style.setProperty("--portal-dock-height",`${height}px`);
      else root.style.removeProperty("--portal-dock-height");
    };
    measure();
    if(typeof ResizeObserver==="undefined"){window.addEventListener("resize",measure);return ()=>{window.removeEventListener("resize",measure);cleanup();};}
    const observer=new ResizeObserver(measure);
    observer.observe(dock);
    return ()=>{observer.disconnect();cleanup();};
  }, [dockHost]);
  const drawer = useRef<HTMLElement>(null);
  const [highlight, setHighlight] = useState(0);
  const [searchFocused, setSearchFocused] = useState(false);
  const [small, collapse] = useState(false),
    [open, toggle] = useState(false);
  const [expanded, expand] = useState<string[]>([]);
  // Only menu labels are remembered. The current role still determines the links.
  const storageKey = "ijc-sidebar-sections-v2";
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? "[]");
      if (Array.isArray(saved))
        expand(saved.filter((item) => typeof item === "string"));
    } catch {
      // Restricted storage still allows toggling within the current page.
    }
  }, []);
  function toggleSection(title: string, reveal: boolean) {
    const next = reveal
      ? Array.from(new Set([...expanded, title]))
      : expanded.filter((item) => item !== title);
    expand(next);
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // The in-memory selection remains usable.
    }
  }
  const home = admin ? "/admin" : "/dashboard";
  useEffect(() => {
    toggle(false);
  }, [path, params]);
  useEffect(() => {
    collapse(localStorage.getItem("ijc-nav") === "small");
  }, []);

  const [dark, theme] = useState(false),
    [active, badge] = useState(0),
    [role, assign] = useState(""),
    [avatar, photo] = useState(""),
    [name, identify] = useState(""),
    [q, search] = useState(""),
    [hits, results] = useState<string[][]>([]);
  const election = "/dashboard/elections";
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {e.preventDefault(); toggle(false); requestAnimationFrame(()=>searchInput.current?.focus());}
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  useEffect(() => {
    const desktop=window.matchMedia("(min-width:1050px)");
    const closeOnDesktop=()=>{if(desktop.matches)toggle(false);};
    desktop.addEventListener("change",closeOnDesktop);
    return ()=>desktop.removeEventListener("change",closeOnDesktop);
  }, []);
  useEffect(() => {
    if(!open)return;
    // Leave the scroll position intact; the mobile CSS locks the page scroller while open.
    // Inert the page content and skip links without changing their previous states.
    const content=Array.from(document.querySelectorAll<HTMLElement>("main, .skip-link")).filter(el=>!el.contains(drawer.current)&&!el.inert);
    for(const el of content)el.inert=true;
    drawer.current?.querySelector<HTMLButtonElement>(".mobile")?.focus({preventScroll:true});
    return ()=>{for(const el of content)el.inert=false;};
  }, [open]);
  useEffect(() => {
    const db = createClient();
    let alive = true;
    const syncTheme=()=>{try{theme(localStorage.getItem("ijc-theme")==="dark");}catch{}};
    syncTheme();window.addEventListener("ijc-theme-changed",syncTheme);window.addEventListener("storage",syncTheme);
    let roleRequest = 0;
    async function refreshRole() {
      const version = ++roleRequest;
      const id = userId || (await db.auth.getUser()).data.user?.id;
      if (!id) return;
      const [{ data, error }, positionResult] = await Promise.all([db.rpc("portal_role"), db.from("member_directory").select("club_position").eq("id",id).maybeSingle()]);
      if (alive && version === roleRequest) { if (!error || !isTransientRefresh(error)) assign(error ? "" : data || ""); if (!positionResult.error || !isTransientRefresh(positionResult.error,positionResult.status)) setPosition(positionResult.error ? null : positionResult.data?.club_position || null); setAccountId(id); }
    }
    void refreshRole();
    const roleTimer = setInterval(refreshRole, 30000);
    window.addEventListener("focus", refreshRole);
    window.addEventListener("club-members-changed", refreshRole);
    const roleChannel = db.channel("sidebar-role-refresh").on("postgres_changes", {event:"UPDATE",schema:"public",table:"finance_control"},refreshRole).subscribe();
    async function refresh() {
      const { data } = await db.rpc("election_list");
      if (alive)
        badge(
          data?.elections?.filter(
            (e: { phase: string }) => e.phase === "Voting",
          ).length || 0,
        );
    }
    void refresh();
    const timer = setInterval(refresh, 60000);
    void (async () => {
      const id = userId || (await db.auth.getUser()).data.user?.id;
      if (!id) return;
      const { data } = await db
        .from("profiles")
        .select("full_name,avatar_url")
        .eq("id", id)
        .single();
      const url = await signedAvatarUrl(db, data?.avatar_url);
      if (alive) {
        identify(data?.full_name || "Account");
        photo(url || "");
      }
    })();
    return () => {
      alive = false;
      clearInterval(roleTimer);
      window.removeEventListener("ijc-theme-changed",syncTheme);window.removeEventListener("storage",syncTheme);
      window.removeEventListener("focus", refreshRole);
      window.removeEventListener("club-members-changed", refreshRole);
      void db.removeChannel(roleChannel);
      clearInterval(timer);
    };
  }, [userId]);
  useEffect(() => {
    const term = q.trim().toLowerCase();
    results([]);
    if (term.length < 2) return;
    let current = true;
    const timer = setTimeout(async () => {
      const db = createClient();
      const now=new Date().toISOString();
      const [docs, events, pastEvents, news, people, meetings] = await Promise.all([
        db.from("club_resources").select("title,category"),
        db.from("events").select("id,title").is("cancelled_at", null).gte("event_date",now).order("event_date").order("id").limit(100),
        db.from("events").select("id,title").is("cancelled_at",null).lt("event_date",now).order("event_date",{ascending:false}).order("id").limit(100),
        db.from("announcements").select("title"),
        db.from("member_directory").select("id,full_name,club_position").ilike("full_name", "%" + term.replace(/[%_]/g,"") + "%").limit(10),
        db.rpc("portal_topics"),
      ]);
      const matches: string[][] = [];
      for (const r of docs.data || [])
        matches.push([r.title, "/resources?q=" + encodeURIComponent(r.title)]);
      for (const r of [...(events.data||[]),...(pastEvents.data||[])]) matches.push([r.title, "/events#event-" + r.id]);
      for (const r of news.data || []) matches.push([r.title, "/updates?q=" + encodeURIComponent(r.title)]);
      for (const r of people.data || [])
        matches.push([r.full_name + (r.club_position ? " · " + displayClubPosition(r.club_position) : ""), "/members/" + r.id]);
      for (const r of meetings.data || [])
        matches.push([r.label, office + "/" + r.kind.toLowerCase() + "s"]);
      if (current)
        results(
          matches
            .filter(([label]) => label?.toLowerCase().includes(term))
            .slice(0, 10),
        );
    }, 300);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [q]);
  const financeAccess = financeOperationsAccess(admin, role);
  type Destination={label:string;tabs:string[][]};
  const workspaces:Record<string,Destination[]>={
    Membership:[
      {label:"Member directory",tabs:[["Directory","/members"]]},
      ...(admin?[{label:"Membership management",tabs:[
        ["Members","/admin/members"],["Applications","/admin/applications"],
        ["Invitations","/admin/members?tab=invitations"],["Test accounts","/admin/members?tab=test-accounts"],
      ]}]:[]),
      {label:"Accountability",tabs:[["Accountability","/dashboard/accountability"]]},
      {label:"Birthdays & celebrations",tabs:[["Celebrations","/dashboard/community"]]}
    ],
    "Club finances":[
      {label:"Financial overview",tabs:[["Overview",finance]]},
      ...(!admin?[{label:"My finances",tabs:[["My finances","/dashboard/ledger"]]}]:[]),
      {label:"Member statements",tabs:[["Statements",finance+"/members"],["Dues",finance+"/dues"],["Outstanding balances",finance+"/outstanding"],["Financial register",finance+"/register"]]},
      ...(financeAccess.seesExpenseApprovals?[{label:"Finance operations",tabs:[
        ...(financeAccess.reviewsPayments?[["Payment review","/dashboard/payments"]]:[]),
        ...(admin?[["Contribution intake","/dashboard/payments?view=contributions"]]:[]),
        ...(financeAccess.postsLedger?[["Ledger operations",finance+"/manage"],["Refunds",finance+"/refunds"],["Billing",office+"/billing"]]:[]),
        ["Expense approvals",office+"/approvals"],
      ]}]:[]),
      {label:"Financial ledger",tabs:[["Transactions",finance+"/transactions"],["Ledger audit",finance+"/audit"]]},
      {label:"Investments",tabs:[["Investments",finance+"/investments"]]},
      {label:"Reports",tabs:[["Reporting centre","/dashboard/reports"],["Reports",finance+"/reports"]]}
    ],
    "Club operations":[
      {label:"Meetings & minutes",tabs:[["Meetings",office+"/meetings"]]},
      {label:"Projects",tabs:[["Projects",office+"/projects"]]},
      {label:"Events",tabs:[["Events","/events"],...(admin?[["Manage events","/admin/events"]]:[])]},
      ...(!admin?[{label:"My responsibilities",tabs:[["My responsibilities","/dashboard/actions"]]}]:[]),
      {label:"Club office",tabs:[["Club office",office]]}
    ],
    "Elections & governance":[
      {label:"Leadership & governance",tabs:[["Executive Officers",office+"/officers"],...(admin?[["Roles & permissions","/admin/roles"]]:[])]},
      {label:"Elections & voting",tabs:[["Voting",election],["Nominations",election+"?view=nominations"],["Results",election+"?view=history"],["Advisory polls",office+"/polls"]]}
    ],
    Welfare:[{label:"Welfare",tabs:[["Welfare fund",finance+"/welfare"],["Requests & history",office+"/welfare"]]}],
    "Communications & resources":[
      {label:"Communications",tabs:[["Announcements","/updates"],...(admin?[["Manage announcements","/admin/announcements"]]:[])]},
      {label:"Document centre",tabs:[["Document library","/resources"],["Constitution","/resources/constitution"],...(admin?[["Manage documents","/admin/resources"]]:[])]}
    ],
    ...(admin||role==="Auditor"?{Administration:[
      ...(admin?[
        {label:"Website management",tabs:[["Content","/admin/content"],["Media","/admin/media"],["Club details",office+"/website"],["Settings","/admin/settings"]]},
        {label:"System management",tabs:[["Knowledge Centre","/admin/knowledge"],["Automation Centre","/admin/automation"]]},
        {label:"Audit trail",tabs:[["Administrative audit","/admin/audit-log"],["Officer activity",office+"/audit"]]}
      ]:[{label:"Officer activity",tabs:[["Officer activity",office+"/audit"]]}])
    ]}:{})
  };
  const groups:Record<string,string[][]>=Object.fromEntries(Object.entries(workspaces).map(([group,items])=>[group,items.map(item=>[item.label,item.tabs[0][1]])]));
  const direct:string[][]=[["Ask Jubilant","/dashboard/ask"],["Notifications","/dashboard/notifications"],["My Account","/dashboard/settings"],["Accessibility","/help/accessibility"],["Help","/dashboard/help"],...(accountId?[["Profile","/members/"+accountId]]:[])];
  const allWorkspaces=Object.values(workspaces).flat();
  const links=[...Object.values(groups).flat(),...allWorkspaces.flatMap(w=>w.tabs),...direct];
  function exactCurrent(href:string){
    const [route,query]=href.split("?");
    if(route!==path)return false;
    if(!query && route==="/admin/members" && ["invitations","test-accounts"].includes(params.get("tab") ?? ""))return false;
    if(route==="/dashboard/payments" && !query && (params.get("view")==="contributions" || params.has("member")))return false;
    if(route==="/dashboard/payments" && query==="view=contributions")return params.get("view")==="contributions" || params.has("member");
    if(route===election)return electionView(new URLSearchParams(query).get("view"))===electionView(params.get("view"));
    if(query)return Array.from(new URLSearchParams(query)).every(([key,value])=>params.get(key)===value);
    return true;
  }
  const currentWorkspace=allWorkspaces.find(w=>w.tabs.some(([,href])=>exactCurrent(href)));
  const accountTabs=[...(accountId?[["Profile","/members/"+accountId]]:[]),["Settings","/dashboard/settings"],["Notification preferences","/dashboard/notifications/preferences"]];
  const accountCurrent=accountTabs.some(([,href])=>exactCurrent(href));
  const activeTabs=currentWorkspace?.tabs??(accountCurrent?accountTabs:[]);
  function isCurrent(href:string){
    if(exactCurrent(href))return true;
    return allWorkspaces.some(w=>w.tabs[0][1]===href&&w.tabs.some(([,url])=>exactCurrent(url)))||(href===("/dashboard/settings")&&accountCurrent);
  }
  function groupCurrent(items:string[][]){
    return items.some(([,href])=>isCurrent(href))||(items.some(([,href])=>href==="/members")&&path.startsWith("/members/")&&path!=="/members/"+accountId);
  }
  const activeGroup = Object.entries(groups).find(([,items])=>groupCurrent(items))?.[0];
  useEffect(()=>{if(activeGroup) expand(old=>old.includes(activeGroup)?old:[...old,activeGroup]);},[activeGroup]);
  const searchTerm = q.trim().toLowerCase();
  const searchLinks = [["Dashboard", home], ...links].map(([label, href]) => ({ label, display: local(label), href }));
  const searchHits = hits.map(([label, href]) => ({ label, display: label, href }));
  const suggestions = Array.from(new Map(
    [...searchLinks, ...searchHits]
      .filter(({ label, display }) => label?.toLowerCase().includes(searchTerm) || display?.toLowerCase().includes(searchTerm))
      .map(item => [item.href, item]),
  ).values()).slice(0, 12);
  const crumb = activeTabs.find(([,href])=>exactCurrent(href))?.[0] || links.find(([,href])=>exactCurrent(href))?.[0] || (path.startsWith("/members/") ? "Member profile" : path.startsWith("/dashboard/ledger/") ? "Payment receipt" : path.split("/").pop()?.replaceAll("-"," "));
  const groupLanding = activeGroup ? groups[activeGroup]?.[0] : undefined;
  useEffect(()=>setHighlight(0),[q,hits]);
  function closeDrawer(){toggle(false);requestAnimationFrame(()=>mobileMenu.current?.focus({preventScroll:true}));}
  const shortcuts = [
    ["Home", home, House],
    ["Finances", financeAccess.reviewsPayments ? "/dashboard/payments" : financeAccess.seesExpenseApprovals ? office+"/approvals" : "/dashboard/ledger", Wallet],

    ["Meetings", office+"/meetings", CalendarDays],
    ["Alerts", "/dashboard/notifications", Bell],
  ] as const;
  const dockMarkup = (
    <nav aria-label={local("Mobile shortcuts")} className="ijc-dock" data-night={dark} ref={mobileDock} lang={language} inert={open}>
        {shortcuts.map(([label, href, Icon]) => (
          <Link
            key={label}
            href={href}
            aria-current={isCurrent(href)||href===office+"/meetings"&&path.startsWith(href+"/")?"page":undefined}
          >
            <span className="ijc-dock-icon"><Icon size={20} aria-hidden="true"/>{label==="Alerts"&&unread>0&&<span className="ijc-dock-count" aria-hidden="true">{unread>99?"99+":unread}</span>}</span>
            <span className="ijc-dock-label">{local(label)}</span>
            {label==="Alerts"&&unread>0&&<span className="sr-only"> ({unread} {local("unread notifications")})</span>}
          </Link>
        ))}
        <button
          ref={mobileMenu}
          aria-controls="portal-sidebar"
          aria-expanded={open}
          onClick={() => {
            toggle(!open);
          }}
        >
          <span className="ijc-dock-icon"><Menu size={20} aria-hidden="true"/></span>
          <span className="ijc-dock-label">{local("More")}</span>
        </button>
      </nav>
  );
  return (
    <div
      className={
        "ijc-nav " +
        (path==="/dashboard/ask"?"jai-portal-nav ":"") +
        (dark ? "night " : "") +
        (small ? "compact " : "") +
        (open ? "expanded" : "")
      }
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          if (open) closeDrawer();
        }
      }}
    >
      <div className="portal-bar" lang={language} inert={open}>
        <nav className="portal-breadcrumb" aria-label={local("Breadcrumb")}><Link href={home}>{local("Home")}</Link>{path !== home && <>{activeGroup && <span className="portal-crumb-group"><ChevronRight size={14} aria-hidden="true"/>{groupLanding && !isCurrent(groupLanding[1]) ? <Link href={groupLanding[1]}>{local(activeGroup)}</Link> : <span>{local(activeGroup)}</span>}</span>}<span className="portal-crumb capitalize" aria-current="page"><ChevronRight size={14} aria-hidden="true"/><span className="portal-crumb-label">{local(crumb ?? "")}</span></span></>}</nav>
        {path!=="/dashboard/ask"&&<div className="portal-search">
          <Search size={16} />
          <input
            ref={searchInput}
            aria-label={local("Search pages and club records")}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={!!q.trim() && searchFocused}
            aria-controls="portal-search-results"
            aria-activedescendant={q.trim() && searchFocused && suggestions.length ? "portal-hit-"+Math.min(highlight,suggestions.length-1) : undefined}
            onFocus={()=>setSearchFocused(true)}
            onBlur={()=>setSearchFocused(false)}
            placeholder={local("Search portal…")}
            value={q}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {search("");setSearchFocused(false);}
              if(e.key === "ArrowDown"){e.preventDefault();setHighlight(i=>Math.min(i+1,Math.max(0,suggestions.length-1)));}
              if(e.key === "ArrowUp"){e.preventDefault();setHighlight(i=>Math.max(0,i-1));}
              if(e.key === "Enter" && q.trim() && suggestions.length){e.preventDefault();router.push(suggestions[Math.min(highlight,suggestions.length-1)].href);search("");setSearchFocused(false);searchInput.current?.blur();}
            }}
          />
          <kbd className="portal-search-shortcut">Ctrl K</kbd>
          {q.trim() && searchFocused && (
            <div id="portal-search-results" role="listbox">
              {suggestions.length
                ? suggestions.map(({ display, href }, i) => (
                    <Link id={"portal-hit-"+i} role="option" aria-selected={i===highlight} key={display+href} href={href} onMouseDown={e=>e.preventDefault()} onClick={() => {search("");setSearchFocused(false);}}>
                      {display}
                    </Link>
                  ))
                : <p className="p-3 text-sm">{local("No matching pages or records.")}</p>}
            </div>
          )}
        </div>}
        <div className="portal-bar-actions">
          {active > 0 && (
            <Link className="live-vote" href={election + "?view=Voting"}>
              {active} live
            </Link>
          )}
          <button
            aria-label={local(dark ? "Light mode" : "Dark mode")}
            onClick={() => {
              try{localStorage.setItem("ijc-theme", dark ? "light" : "dark");window.dispatchEvent(new Event("ijc-theme-changed"));}catch{}
              theme(!dark);
            }}
          >
            {dark ? <Sun size={19} /> : <Moon size={19} />}
          </button>
          <Link className="portal-notifications" href="/dashboard/notifications" aria-label={unread+" unread notifications"} aria-current={isCurrent("/dashboard/notifications")?"page":undefined} title={local("Notifications")}><Bell size={19}/>{unread>0&&<b>{unread>99?"99+":unread}</b>}</Link>
        </div>
      </div>
      {activeTabs.length>1&&currentWorkspace?.label!=="Membership management"&&path!==election&&!["/resources","/resources/constitution"].includes(path)&&<div className="workspace-tabs-bar" inert={open}><div className="workspace-tabs-heading"><span>{local(currentWorkspace?.label ?? "My Account")}</span></div><nav aria-label={local("Workspace sections")} className="workspace-tabs" lang={language}>{activeTabs.map(([label,href])=><Link key={href} href={href} aria-current={exactCurrent(href)?"page":undefined}>{local(label)}</Link>)}</nav></div>}
      {open && (
        <button
          className="veil"
          aria-label={local("Close navigation")}
          tabIndex={-1}
          onClick={closeDrawer}
        />
      )}
      <aside ref={drawer} lang={language} role={open?"dialog":undefined} aria-modal={open?true:undefined} aria-label={local("Portal navigation")} id="portal-sidebar" onKeyDown={e=>{if(open && e.key==="Tab"){const list=Array.from(drawer.current?.querySelectorAll<HTMLElement>('a[href],button:not([disabled])')||[]).filter(el=>el.getClientRects().length>0);if(list.length && ((e.shiftKey && document.activeElement===list[0])||(!e.shiftKey && document.activeElement===list[list.length-1]))){e.preventDefault();(e.shiftKey?list[list.length-1]:list[0]).focus();}}}}>
        <div className="ijc-brand">
          <Link href="/">
            <strong className="ijc-monogram" aria-hidden="true"><ClubMark size={40}/></strong><span>Idanre Jubilant Club<small>{local(admin ? "Management portal" : "Member portal")}</small></span>
          </Link>
          <button
            className="desk"
            aria-label={local(small ? "Expand navigation" : "Collapse navigation")}
            onClick={() => {
              localStorage.setItem("ijc-nav", small ? "full" : "small");
              collapse(!small);
            }}
          >
            {small ? <PanelLeftOpen /> : <PanelLeftClose />}
          </button>
          <button
            className="mobile"
            aria-label={local("Close menu")}
            onClick={closeDrawer}
          >
            <X />
          </button>
        </div>
        <nav
          aria-label={local("Portal")}
          className="rail"
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("a")) {
              toggle(false);
            }
          }}
        >
          <div className="rail-section-label">{local("Workspace")}</div>
          <Link
            title={local("Dashboard")}
            aria-label={local("Dashboard")}
            href={home}
            aria-current={path === home ? "page" : undefined}
          >
            <House size={18} />
            <span>{local("Dashboard")}</span>
          </Link>
          {Object.entries(groups).map(([title, items], index) => {
            const Icon = icons[title] || FolderOpen,
              shown = expanded.includes(title), current = groupCurrent(items);
            return (
              <div key={title} className="rail-group">
                {title==="Administration" && <div className="rail-section-label">{local("Administration")}</div>}
                <button
                  type="button"
                  title={local(title)}
                  aria-label={local(title)}
                  aria-expanded={shown && (!small || open)}
                  data-current={current}
                  aria-controls={"rail-" + index}
                  onClick={() => {
                    const compact =
                      small && window.matchMedia("(min-width:1050px)").matches;
                    if (compact) {
                      collapse(false);
                      localStorage.setItem("ijc-nav", "full");
                    }
                    toggleSection(title, compact || !shown);
                  }}
                >
                  <Icon size={18} />
                  <span>{local(title)}</span>
                  {title === "Elections & governance" && active > 0 && <b>{active}</b>}
                  <ChevronDown size={15} />
                </button>
                <div
                  hidden={!shown}
                  className="branch"
                  id={"rail-" + index}
                >
                  {items.map(([label, href]) => {
                    const Sub = icons[label] || FileText;
                    return (
                      <Link
                        key={href}
                        href={href}
                        title={local(label)}
                        aria-current={isCurrent(href) ? "page" : undefined}
                      >
                        <Sub size={15} />
                        <span>{local(label)}</span>
                        {label === "Notifications" && unread > 0 && (
                          <b>{unread}</b>
                        )}
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
          <div className="rail-section-label">{local("Quick access")}</div>
          {direct.filter(([label])=>!["Profile"].includes(label)).map(([label,href])=>{const Icon=icons[label]||FileText;return <Link className="rail-quick" key={href} href={href} title={local(label)} aria-label={local(label)} aria-current={isCurrent(href)?"page":undefined}><Icon size={18}/><span>{local(label)}</span>{label==="Notifications"&&unread>0&&<b>{unread}</b>}</Link>;})}
        </nav>
        <div className="rail-account-footer"><Link className="rail-account" href={accountId?"/members/"+accountId:"/dashboard/settings"} title={name||"My account"} onClick={()=>toggle(false)}><span className="rail-avatar" style={avatar?{backgroundImage:"url("+avatar+")"}:{}}>{!avatar&&(name[0]||"IJ")}</span><span className="rail-account-copy"><strong>{name||"My account"}</strong><small>{displayClubPosition(position)} · {local(admin ? "Administrator" : "Member access")}</small></span><ChevronRight size={15}/></Link><div className="rail-exit" title="Sign out"><SignOutButton/></div></div>
      </aside>
      {dockHost?createPortal(dockMarkup,dockHost):dockMarkup}
    </div>
  );
}
