export const categories: readonly string[];
export const priorities: readonly string[];
export const pageSize: number;
export type Notice = {id:string;title:string;body:string;href:string;type:string;created_at:string;read_at:string|null};
export function safeNoticeHref(href:unknown):string|null;
export function presentation(item:Pick<Notice,"href"|"title"|"type">):{category:string;priority:string;label:string;href:string|null};
export function dateGroup(value:string,now?:number):string;
export function filterNotices<T extends Notice>(items:T[],filters?:{query?:string;view?:string;category?:string;priority?:string}):T[];
