export function outstandingForMember(bills: {id:string;due:number;paid:number}[] | null | undefined,memberId:string):number|null;
export function combinedPending(personal:{count:number|null;error?:unknown}|null,meeting:{count:number|null;error?:unknown}|null):number|null;
export type DashboardMeeting={meeting_id:string;title:string;start_at:string;duration_minutes:number;stage:string;can_participate:boolean;started_at:string|null;ended_at:string|null;format:string;venue:string;provider:string;join_url:string|null};
export function nextMemberMeeting(rows:unknown,now?:number):DashboardMeeting|null;
export function dateParts(value:string):{day:string;month:string;date:string;time:string};
