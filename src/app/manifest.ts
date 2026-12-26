import type {MetadataRoute} from "next";
import {brandAssets} from "@/lib/brand-assets.generated";
export default function manifest():MetadataRoute.Manifest{return {
 name:"Idanre Jubilant Club",short_name:"Jubilant",description:"The official Idanre Jubilant Club app for members, events, announcements and club services.",lang:"en",categories:["social","lifestyle"],
 id:"/",start_url:"/",scope:"/",display:"standalone",background_color:"#ffffff",theme_color:"#102b3f",
 shortcuts:[{name:"Club website",url:"/"},{name:"Member sign in",url:"/login"},{name:"Member dashboard",url:"/dashboard"}],
 icons:[
 {src:brandAssets.icon192,sizes:"192x192",type:"image/png",purpose:"any"},
 {src:brandAssets.icon512,sizes:"512x512",type:"image/png",purpose:"any"},
 {src:brandAssets.maskable,sizes:"512x512",type:"image/png",purpose:"maskable"},
 {src:brandAssets.mark,sizes:"any",type:"image/svg+xml",purpose:"any"}
 ]
};}
