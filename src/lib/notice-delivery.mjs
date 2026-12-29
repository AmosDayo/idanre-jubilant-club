/** Classification is presentation only. Database permissions control delivery. @param {string} href @param {string} title */
export function noticeCategory(href,title){
 if(href.startsWith("/dashboard/office/meetings")||href==="/dashboard#meeting-actions"||/meeting/i.test(title))return "Meetings";
 if(href.startsWith("/dashboard/payments")||href.startsWith("/dashboard/ledger")||href.startsWith("/dashboard/finance"))return "Finance";
 return "Club updates";
}
/** @param {string} category */
export function genericNotice(category){
 if(category==="birthday")return {subject:"Jubilant Club · Celebrations",message:"A birthday celebration is available in your secure member portal."};
 return category==="meeting"?{subject:"Jubilant Club · Meeting update",message:"A club meeting update is available in your secure member portal."}:{subject:"Jubilant Club · Financial update",message:"A financial notification is available in your secure member portal."};
}
