import {Newspaper,Search,ArrowRight,ChevronLeft,ChevronRight} from "lucide-react";
import Link from "next/link";
import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import RoleNavigation from "@/components/RoleNavigation";
import {archivePage} from "@/lib/member-experience.mjs";
import "../member-experience.css";

const size=12;
type Announcement={id:string;title:string;body:string;published_at:string};
const format=(value:string)=>new Date(value).toLocaleString("en-NG",{dateStyle:"long",timeStyle:"short",timeZone:"Africa/Lagos"})+" WAT";
export default async function MemberUpdatesPage({searchParams}:{searchParams:Promise<{q?:string;page?:string}>}){
 const params=await searchParams,q=typeof params.q==="string"?params.q.trim().slice(0,120):"",term=q.replace(/[%_*\\]/g," ").trim();
 const supabase=await createClient(),{data:{user},error:authError}=await supabase.auth.getUser();
 if(authError||!user)redirect("/login");
 const query=()=>{const base=supabase.from("announcements").select("id",{count:"exact",head:true});return term?base.ilike("title","%"+term+"%"):base;};
 const [profile,count]=await Promise.all([supabase.from("profiles").select("role").eq("id",user.id).single(),query()]);
 if(profile.error||!profile.data||count.error)throw Error("Unable to load club updates.");
 const total=count.count??0,page=archivePage(params.page,total,size),pages=Math.max(1,Math.ceil(total/size));
 const base=supabase.from("announcements").select("id,title,body,published_at");
 const rows=await (term?base.ilike("title","%"+term+"%"):base).order("published_at",{ascending:false}).order("id",{ascending:false}).range((page-1)*size,page*size-1);
 if(rows.error)throw Error("Unable to load club updates.");
 const items=(rows.data||[]) as Announcement[],featured=!term&&page===1?items[0]:null;
 const href=(p:number)=>({pathname:"/updates",query:{...(q?{q}:{}),...(p>1?{page:p}:{})}});
 return <><RoleNavigation userId={user.id} role={profile.data.role}/><main className="mx-page" id="main-content" tabIndex={-1}><div className="mx-shell">
 <header className="mx-hero"><div><span className="mx-kicker">IDANRE JUBILANT CLUB · COMMUNICATIONS</span><h1>Club newsroom</h1><p>Official announcements and important updates from the club.</p></div><span className="mx-emblem"><Newspaper size={32}/></span></header>
 <form action="/updates" method="get" className="mx-panel mx-toolbar"><label className="mx-search"><Search size={18}/><input type="search" name="q" defaultValue={q} placeholder="Search announcement titles" aria-label="Search announcement titles" maxLength={120}/></label><button type="submit" className="mx-control mx-primary">Search</button>{q&&<Link href="/updates" className="mx-control">Clear</Link>}</form>
 {featured&&<article className="mx-feature"><span className="mx-kicker">LATEST ANNOUNCEMENT</span><h2>{featured.title}</h2><time dateTime={featured.published_at}>{format(featured.published_at)}</time><p>{featured.body}</p></article>}
 <section className="mx-panel mx-stack" aria-label="Announcement archive"><div className="mx-toolbar"><h2>{term?"Search results":"Announcement archive"}</h2><span className="mx-muted">{total} published · Page {page} of {pages}</span></div>
 {items.filter(item=>item.id!==featured?.id).map(item=><article className="mx-news" key={item.id}><span className="mx-kicker">CLUB ANNOUNCEMENT</span><h3>{item.title}</h3><time dateTime={item.published_at}>{format(item.published_at)}</time><details><summary>Read announcement <ArrowRight size={17}/></summary><p>{item.body}</p></details></article>)}
 {!items.length&&<div className="mx-empty"><Newspaper size={30}/><h3>{term?"No matching announcements":"No announcements published yet"}</h3>{term&&<Link className="mx-control" href="/updates">Clear search</Link>}</div>}
 <nav className="mx-toolbar" aria-label="Announcement archive pages">{page>1?<Link className="mx-control" href={href(page-1)}><ChevronLeft size={16}/>Previous</Link>:<span className="mx-muted">First page</span>}{page<pages?<Link className="mx-control" href={href(page+1)}>Next<ChevronRight size={16}/></Link>:<span className="mx-muted">Last page</span>}</nav>
 </section></div></main></>;
}
