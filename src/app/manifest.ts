import type {MetadataRoute} from "next";
export default function manifest():MetadataRoute.Manifest{return {
 name:"Idanre Jubilant Club",short_name:"Jubilant",description:"Heritage, unity, progress and service.",
 id:"/",start_url:"/",scope:"/",display:"standalone",background_color:"#ffffff",theme_color:"#102b3f",
 icons:[
 {src:"/brand/jubilant-icon-192-v3.png",sizes:"192x192",type:"image/png",purpose:"any"},
 {src:"/brand/jubilant-icon-512-v3.png",sizes:"512x512",type:"image/png",purpose:"any"},
 {src:"/brand/jubilant-maskable-v3.png",sizes:"512x512",type:"image/png",purpose:"maskable"},
 {src:"/brand/jubilant-mark-v3.svg",sizes:"any",type:"image/svg+xml",purpose:"any"}
 ]
};}
