import Link from "next/link";
import Image from "next/image";
import {redirect} from "next/navigation";
import {CalendarDays,CalendarCheck,Wallet,ClipboardList,Receipt,Users,FileText,HandHeart,Vote,HelpCircle,IdCard,ArrowRight,ShieldCheck,Settings,Megaphone,Video,CheckCircle2,Clock} from "lucide-react";
import type {ReactNode} from "react";
import {createClient} from "@/lib/supabase/server";
import {signedAvatarUrl} from "@/lib/supabase/avatars";
import {displayClubPosition} from "@/lib/club-position";
import {ledger,money,today} from "./finance/ledger";
import {outstandingForMember,combinedPending,nextMemberMeeting,dateParts} from "@/lib/member-dashboard.mjs";
import {meetingUrl} from "@/lib/meeting-centre.mjs";
import MemberNavigation from "@/components/MemberNavigation";
import MemberNextActions from "@/components/MemberNextActions";
import MemberWelcomeGuide from "@/components/MemberWelcomeGuide";
import BirthdayDashboard from "@/components/BirthdayDashboard";
import DashboardUnreadMetric from "@/components/DashboardUnreadMetric";
import "./member-dashboard.css";

export default async function DashboardPage(){
 const supabase=await createClient();
 const {data:{user},error:authError}=await supabase.auth.getUser();
 if(authError||!user)redirect("/login");
 const {data:profile,error:profileError}=await supabase.from("profiles").select("role,full_name,membership_status,membership_number,join_date,phone,home_address,occupation,avatar_url,date_of_birth").eq("id",user.id).single();
 if(profileError||!profile)throw Error("Unable to verify membership access.");
 if(profile.role==="admin")redirect("/admin");
 const active=["Active","Dues Paid"].includes(profile.membership_status);
 const firstName=(profile.full_name||"Member").trim().split(/\s+/)[0]||"Member";
 if(!active){
   const pending=profile.membership_status==="Pending"||!profile.membership_status;
   return <><a className="skip-link" href="#member-overview">Skip to member overview</a><MemberNavigation userId={user.id}/><main id="main-content" tabIndex={-1} className="md-page"><div className="md-shell">
    <header className="md-hero" id="member-overview" tabIndex={-1}><div><span className="md-kicker">IDANRE JUBILANT CLUB · MEMBER PORTAL</span><h1>Welcome, {firstName}.</h1><p>Follow your membership status and next steps.</p><span className="md-status" data-active="false"><Clock size={16}/>{profile.membership_status||"Pending"} membership</span></div></header>
    <section className="md-panel md-status-panel"><span className="md-icon"><ShieldCheck size={24}/></span><h2>{pending?"Your application is under review":"Membership status update"}</h2><p>{pending?"The club administrators will review your details. There is no need to apply again.":"Your member services are currently restricted. Contact the club for assistance."}</p><div className="md-buttons"><Link className="md-button md-primary" href="/application-status">Check application status<ArrowRight size={16}/></Link><Link className="md-button md-secondary" href="/club/contact">Contact the club</Link><Link className="md-button md-secondary" href="/dashboard/settings">Profile settings</Link></div></section>
   </div></main></>;
 }
 const [personalFinance,personalPending,meetingPending,meetingOverdue,attendance,unread,events,meetingSchedule,elections,news,office,position,avatarPreviewUrl,celebrations]=await Promise.all([
   supabase.rpc("finance_read_personal"),
   supabase.from("pending_actions").select("id",{count:"exact",head:true}).eq("user_id",user.id).eq("status","Pending"),
   supabase.from("club_meeting_actions").select("id",{count:"exact",head:true}).eq("assignee",user.id).eq("status","Pending"),
   supabase.from("club_meeting_actions").select("id",{count:"exact",head:true}).eq("assignee",user.id).eq("status","Pending").lt("due_date",today()),
   supabase.from("event_attendance").select("id",{count:"exact",head:true}).eq("member_id",user.id),
   supabase.from("notifications").select("id",{count:"exact",head:true}).eq("user_id",user.id).is("read_at",null),
   supabase.from("events").select("id,title,event_date,venue").is("cancelled_at",null).gte("event_date",new Date().toISOString()).order("event_date").limit(3),
   supabase.rpc("club_meeting_schedule_list"),
   supabase.rpc("election_list"),
   supabase.from("announcements").select("title,body,published_at").order("published_at",{ascending:false}).limit(1),
   supabase.rpc("club_overview"),
   supabase.from("member_directory").select("club_position").eq("id",user.id).maybeSingle(),
   signedAvatarUrl(supabase,profile.avatar_url),
   supabase.rpc("club_birthday_centre")
 ]);
 const responses=events.data?.length&&!events.error?await supabase.from("event_rsvps").select("event_id").eq("user_id",user.id).in("event_id",events.data.map(event=>event.id)):null;
 let balance:number|null=null;
 if(!personalFinance.error&&personalFinance.data?.mode==="personal"&&Array.isArray(personalFinance.data.events)&&Array.isArray(personalFinance.data.people)){
   try{balance=outstandingForMember(ledger(personalFinance.data).bills,user.id);}catch{balance=null;}
 }
 const pending=combinedPending(personalPending,meetingPending);
 const clubPosition=displayClubPosition(position.data?.club_position||office.data?.role);
 const profileComplete=Boolean(profile.full_name?.trim()&&profile.phone?.trim()&&profile.home_address?.trim()&&profile.occupation?.trim());
 const ballot=(!elections.error?(elections.data?.elections as {id:string;title:string;phase:string;eligible:boolean;voted:boolean;ends:string}[]|undefined):undefined)?.filter(contest=>contest.phase==="Voting"&&contest.eligible&&!contest.voted).sort((a,b)=>a.ends.localeCompare(b.ends))[0];
 const responded=new Set(responses?.data?.map(r=>r.event_id));
 const nextEvent=events.error||responses?.error?undefined:events.data?.find(e=>!responded.has(e.id));
 const welfare=!office.error&&(office.data?.cases as {author:string;kind:string;stage:string}[]|undefined)?.some(c=>c.author===user.id&&c.kind==="Welfare"&&c.stage==="Open");
 const meeting=meetingSchedule.error?null:nextMemberMeeting(meetingSchedule.data);
 const event=events.error?null:events.data?.[0];
 const next=meeting?{title:meeting.title,when:meeting.start_at,venue:meeting.venue,href:"/dashboard/office/meetings/"+meeting.meeting_id,live:Boolean(meeting.started_at),join:meetingUrl(meeting.join_url,meeting.provider),label:"Meeting details"}:event?{title:event.title,when:event.event_date,venue:event.venue,href:"/events#event-"+event.id,live:false,join:null,label:"View event"}:null;
 const date=next?dateParts(next.when):null;
 const announcement=news.error?undefined:news.data?.[0];
 const profileHref="/members/"+user.id;
 const partial=balance===null||pending===null||Boolean(elections.error||events.error||responses?.error||office.error||meetingOverdue.error);
 const services=[{label:"Submit payment",href:"/dashboard/ledger#submit-payment",Icon:Receipt},{label:"My statement",href:"/dashboard/ledger",Icon:Wallet},{label:"Meetings",href:"/dashboard/office/meetings",Icon:CalendarDays},{label:"Members",href:"/members",Icon:Users},{label:"Documents",href:"/resources",Icon:FileText},{label:"Club requests",href:"/dashboard/office",Icon:HandHeart}];
 return <>
  <a className="skip-link" href="#member-overview">Skip to member overview</a><MemberNavigation userId={user.id}/>
  <main id="main-content" tabIndex={-1} className="md-page"><div className="md-shell">
   <header className="md-hero" id="member-overview" tabIndex={-1}>
    <div><span className="md-kicker">IDANRE JUBILANT CLUB · MEMBER PORTAL</span><h1>Welcome back, {firstName}.</h1><p>Your membership. Your responsibilities. Your club.</p><div className="md-identity"><span className="md-status" data-active="true"><CheckCircle2 size={16}/>{profile.membership_status} membership</span><span>{clubPosition}</span>{profile.membership_number&&<span>Member ID: {profile.membership_number}</span>}</div></div>
    <div className="md-hero-member"><div className="md-avatar">{avatarPreviewUrl?<Image src={avatarPreviewUrl} alt="" fill sizes="56px" className="object-cover"/>:firstName[0].toUpperCase()}</div><div className="md-buttons"><Link className="md-button md-hero-link" href={profileHref}>My profile<ArrowRight size={16}/></Link>{profile.membership_number&&<Link className="md-button md-hero-link" href={profileHref+"#membership-card"}><IdCard size={17}/>Member card</Link>}</div></div>
   </header>
   <BirthdayDashboard data={celebrations.error?null:celebrations.data} hasDate={Boolean(profile.date_of_birth)}/>
   <section className="md-metrics" aria-label="Membership overview">
    <Metric title="Outstanding balance" value={balance===null?"—":money(balance)} icon={<Wallet size={21}/>} href="/dashboard/ledger" note={balance===null?"Balance unavailable":balance===0?"No recorded outstanding balance":"View financial statement"} tone={balance===null?"neutral":balance>0?"warning":"success"}/>
    <Metric title="Pending actions" value={pending===null?"—":String(pending)} icon={<ClipboardList size={21}/>} href="/dashboard/actions" note={pending===null?"Action count unavailable":meetingOverdue.count&&meetingOverdue.count>0?meetingOverdue.count+" overdue meeting action(s)":"Review responsibilities"} tone={meetingOverdue.count&&meetingOverdue.count>0?"warning":"accent"}/>
    <Metric title="Events attended" value={attendance.error||attendance.count===null?"—":String(attendance.count)} icon={<CalendarCheck size={21}/>} href={profileHref+"#member-progress"} note={attendance.error?"Attendance unavailable":"View member activity"} tone="neutral"/>
    <DashboardUnreadMetric userId={user.id} initial={unread.error?null:unread.count}/>
   </section>
   <div className="md-layout">
    <div className="md-column">
     <MemberNextActions profileHref={!profileComplete?"/dashboard/settings":undefined} balance={balance!==null&&balance>0?money(balance):undefined} event={nextEvent} election={ballot} welfare={Boolean(welfare)} personalTasks={personalPending.error?undefined:personalPending.count??undefined} meetingTasks={meetingPending.error?undefined:meetingPending.count??undefined} overdueMeetingTasks={meetingOverdue.error?undefined:meetingOverdue.count??undefined} partial={partial} premium/>
     <section className="md-panel md-services" aria-labelledby="quick-services"><div className="md-section-head"><div><span className="md-overline">MEMBER SERVICES</span><h2 id="quick-services">Quick services</h2><p>Get to the essentials in a few taps.</p></div></div><nav className="md-service-grid" aria-label="Common member services">{services.map(({label,href,Icon})=><Link key={href} href={href}><span className="md-icon"><Icon size={23}/></span><strong>{label}</strong><ArrowRight className="md-service-arrow" size={15}/></Link>)}</nav><div className="md-extra-links"><Link href="/dashboard/finance">Club finances</Link><Link href="/dashboard/elections"><Vote size={16}/>Voting</Link><Link href="/events">Events</Link><Link href="/dashboard/actions">My responsibilities</Link></div></section>
    </div>
    <div className="md-column">
     <section className="md-panel md-next" aria-labelledby="next-meeting-title"><div className="md-section-head"><div><span className="md-overline">STAY CONNECTED</span><h2 id="next-meeting-title">{meeting?.started_at?"Meeting in progress":meeting?"Next club meeting":event?"Next club event":"Meetings & events"}</h2></div><span className="md-icon"><CalendarDays size={21}/></span></div>
      {meetingSchedule.error&&<p role="status">Meeting schedule temporarily unavailable. Check the meeting centre for updates.</p>}
      {next&&date?<><div className="md-event"><div className="md-date"><span>{date.month}</span><strong>{date.day}</strong></div><div><h3>{next.title}</h3><time dateTime={next.when}>{date.date} · {date.time}</time>{next.venue&&<p>{next.venue}</p>}</div></div><Link className="md-button md-primary" href={next.href}>{next.label}<ArrowRight size={17}/></Link>{next.join&&<a className="md-button md-secondary" href={next.join} target="_blank" rel="noopener noreferrer"><Video size={17}/>Join meeting</a>}</>:<p>{events.error||meetingSchedule.error?"Upcoming schedule unavailable.":"No upcoming meeting or event is currently published for you."}</p>}
      <Link className="md-inline" href="/dashboard/office/meetings">Open meeting centre<ArrowRight size={16}/></Link>
     </section>
     <section className="md-panel md-news" aria-labelledby="dashboard-news-title"><div className="md-section-head"><div><span className="md-overline">CLUB COMMUNICATIONS</span><h2 id="dashboard-news-title">Latest announcement</h2></div><span className="md-icon"><Megaphone size={21}/></span></div>{announcement?<><h3>{announcement.title}</h3><p className="md-news-preview">{announcement.body}</p>{announcement.published_at&&<time dateTime={announcement.published_at}>{dateParts(announcement.published_at).date}</time>}</>:<p>{news.error?"Announcements temporarily unavailable.":"No announcements have been published yet."}</p>}<Link className="md-inline" href="/updates">Read club updates<ArrowRight size={16}/></Link></section>
    </div>
   </div>
   <div className="md-support"><MemberWelcomeGuide memberId={user.id} compact/><nav aria-label="Account and support" className="md-support-links"><Link href="/dashboard/settings"><Settings size={17}/>Settings</Link><Link href="/help/accessibility">Accessibility</Link><Link href="/dashboard/help"><HelpCircle size={17}/>Help</Link></nav></div>
  </div></main>
 </>;
}
function Metric({title,value,icon,href,note,tone}:{title:string;value:string;icon:ReactNode;href:string;note:string;tone:string}){
 return <Link className="md-stat md-stat-link" href={href} data-tone={tone}><span className="md-icon">{icon}</span><span className="md-stat-label">{title}</span><strong>{value}</strong><span className="md-stat-foot">{note}<ArrowRight size={15}/></span></Link>;
}
