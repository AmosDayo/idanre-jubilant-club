import ExecutiveSummary from "@/components/ExecutiveSummary";
import MyResponsibilities from "@/components/MyResponsibilities";
import {createClient} from "@/lib/supabase/server";
import {today, verifiedSnapshot} from "@/app/dashboard/finance/ledger";
export default async function AdminOverviewPage(){
 const db=await createClient(), currentYear=Number(today().slice(0,4));
 const {data:{user}}=await db.auth.getUser();
 const [members,activeMembers,pendingMembers,finance,actions,officeResult,attendanceResult,payments,role,meetingPending,meetingOverdue]=await Promise.all([
 db.from("profiles").select("id",{count:"exact",head:true}),
 db.from("profiles").select("id",{count:"exact",head:true}).in("membership_status",["Active","Dues Paid"]),
 db.from("profiles").select("id",{count:"exact",head:true}).eq("membership_status","Pending"),
 db.rpc("finance_read"),
 db.from("pending_actions").select("id",{count:"exact",head:true}).eq("status","Pending"),
 db.rpc("club_overview"),db.rpc("accountability",{report_year:currentYear}),db.rpc("club_payment_list"),
 user?db.from("member_directory").select("club_position").eq("id",user.id).maybeSingle():Promise.resolve({data:null}),
 db.from("club_meeting_actions").select("id",{count:"exact",head:true}).eq("status","Pending"),
 db.from("club_meeting_actions").select("id",{count:"exact",head:true}).eq("status","Pending").lt("due_date",today())
 ]);
 if(finance.error||!finance.data)throw new Error("Financial overview temporarily unavailable.");
 const officialFinance = verifiedSnapshot(finance.data, "official");
 const a=attendanceResult.error?null:attendanceResult.data as {events:{id:string;day:string}[];members:{joined:string|null;attended:string[]}[]}|null;
 const attendance=a?a.members.reduce((out,m)=>{const eligible=a.events.filter(e=>e.day<=today()&&(!m.joined||e.day>=m.joined));const ids=new Set(m.attended);return {eligible:out.eligible+eligible.length,checked:out.checked+eligible.filter(e=>ids.has(e.id)).length};},{eligible:0,checked:0}):null;
 return <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6"><ExecutiveSummary finance={officialFinance} active={activeMembers.error?null:activeMembers.count} total={members.error?null:members.count} pending={pendingMembers.error?null:pendingMembers.count} actions={actions.error?null:actions.count} payments={payments.error?null:payments.data?.pending_count??null} cases={officeResult.error?null:officeResult.data?.cases||[]} attendance={attendance} meetingPending={meetingPending.error?null:meetingPending.count} meetingOverdue={meetingOverdue.error?null:meetingOverdue.count}/>{role.data?.club_position&&<MyResponsibilities role={role.data.club_position}/>}</div>
}
