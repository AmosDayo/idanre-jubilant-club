import type {MetadataRoute} from "next";
export default function sitemap():MetadataRoute.Sitemap {const base=process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/,"");if(!base||!/^https?:\/\//.test(base))return [];return ["","/club/about","/club/leadership","/club/projects","/club/events","/club/gallery","/club/finances","/club/membership","/club/contact","/privacy"].map(path=>({url:base+path}));}
