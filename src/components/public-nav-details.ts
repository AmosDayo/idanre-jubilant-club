import { Home, Landmark, UsersRound, HandHeart, CalendarDays, Images, ChartColumn, IdCard, Mail, ArrowUpRight } from "lucide-react";
const details:Record<string,{icon:typeof Home;description:string}>={
 "/":{icon:Home,description:"Return to the club homepage"},
 "/club/about":{icon:Landmark,description:"Our heritage, mission and values"},
 "/club/leadership":{icon:UsersRound,description:"Meet our executive officers"},
 "/club/projects":{icon:HandHeart,description:"Our initiatives and community impact"},
 "/club/events":{icon:CalendarDays,description:"Club news and upcoming gatherings"},
 "/club/gallery":{icon:Images,description:"Moments from our club"},
 "/club/finances":{icon:ChartColumn,description:"Published financial information"},
 "/club/membership":{icon:IdCard,description:"Membership information"},
 "/club/contact":{icon:Mail,description:"Get in touch with the club"}
};
export const publicNavDetails=(href:string)=>details[href]||{icon:ArrowUpRight,description:""};
export const publicNavGroups=[
 {label:"Discover",hrefs:["/","/club/about","/club/leadership","/club/projects"]},
 {label:"Explore",hrefs:["/club/events","/club/gallery","/club/finances"]},
 {label:"Membership",hrefs:["/club/membership","/club/contact"]}
];
