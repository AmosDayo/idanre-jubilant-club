export function displayClubPosition(value?: string | null) {
  if (value == null || !value.trim()) return "Not assigned";
  return /^(ordinary member|members?\*?)$/i.test(value.trim()) ? "Member" : value;
}

type DirectoryPosition = {club_position:string|null;role:string};
export function directoryPositionOptions(catalogue:unknown,members:readonly DirectoryPosition[]){
 const options=new Map<string,{label:string;count:number}>();
 const add=(raw:string|null)=>{
   const label=displayClubPosition(raw).trim();
   const key=label.toLocaleLowerCase("en");
   if(!options.has(key))options.set(key,{label,count:0});
   return options.get(key)!;
 };
 if(Array.isArray(catalogue))for(const raw of catalogue)if(typeof raw==="string"&&raw.trim())add(raw);
 for(const member of members)add(member.club_position).count++;
 return Array.from(options.values()).map(option=>({...option,value:"position:"+option.label}));
}
export function matchesDirectoryGroup(member:DirectoryPosition,group:string){
 if(!group)return true;
 // Preserve previous account-filter bookmarks; never confuse them with club positions.
 if(group==="admin"||group==="account:admin")return member.role==="admin";
 if(group==="member"||group==="account:member")return member.role==="member";
 const position=group.startsWith("position:")?group.slice("position:".length):group;
 return displayClubPosition(member.club_position).trim().toLocaleLowerCase("en")===position.trim().toLocaleLowerCase("en");
}
export function canonicalDirectoryGroup(group:string,options:ReturnType<typeof directoryPositionOptions>){
 if(group==="admin")return "account:admin";
 if(group==="member")return "account:member";
 if(!group||group==="account:admin"||group==="account:member")return group;
 const position=group.startsWith("position:")?group.slice("position:".length):group;
 return options.find(option=>option.label.toLocaleLowerCase("en")===position.trim().toLocaleLowerCase("en"))?.value||group;
}
