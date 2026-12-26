import "server-only";
import {createClient} from "@supabase/supabase-js";
export function clubService(){const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!url||!key)throw Error("Service unavailable");return createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});}
