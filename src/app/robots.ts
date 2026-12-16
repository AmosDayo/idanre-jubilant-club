import type {MetadataRoute} from "next";
export default function robots():MetadataRoute.Robots {const base=process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/,"");return {rules:{userAgent:"*",allow:"/",disallow:["/admin","/dashboard","/members","/resources","/updates","/api/","/auth/","/application-status","/reset-password","/admin-security"]},...(base?{sitemap:base+"/sitemap.xml"}:{})};}
