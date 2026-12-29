export type Birthday={member:string;name:string;day:string;next_date:string;mine:boolean;sent:boolean};
export type BirthdayWish={id:string;name:string;reaction:string;message:string;year:number};
export type CelebrationData={today:string;birthdays:Birthday[];wishes:BirthdayWish[]};
export type BirthdayPreferences={sharing:boolean;has_date:boolean;notices:boolean};
export function readCelebrations(value:unknown):CelebrationData|null{
 if(!value||typeof value!=="object")return null;
 const v=value as CelebrationData;return /^\d{4}-\d{2}-\d{2}$/.test(v.today)&&Array.isArray(v.birthdays)&&Array.isArray(v.wishes)?v:null;
}
export function nextThirty(today:string){return new Date(Date.parse(today+"T00:00:00Z")+30*86400000).toISOString().slice(0,10);}
export function displayDate(date:string){return new Date(date+"T12:00:00Z").toLocaleDateString("en-NG",{day:"numeric",month:"long",timeZone:"UTC"});}
