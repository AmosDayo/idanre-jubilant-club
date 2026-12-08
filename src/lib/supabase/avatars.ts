import type { SupabaseClient } from "@supabase/supabase-js";

export function getAvatarStoragePath(value: string | null | undefined) {
  if (!value) return null;
  const marker = "/storage/v1/object/public/member-avatars/";
  let path: string;
  if (value.includes(marker)) {
    try {
      path = decodeURIComponent(new URL(value).pathname.split(marker)[1] || "");
    } catch {
      return null;
    }
  } else {
    if (/^https?:\/\//i.test(value)) return null;
    path = value;
  }
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/avatar\.[a-z0-9]+$/i.test(path) ? path : null;
}

export async function signedAvatarUrl(client: SupabaseClient, value: string | null | undefined) {
  const path = getAvatarStoragePath(value);
  if (!path) return null;
  const { data, error } = await client.storage.from("member-avatars").createSignedUrl(path, 60 * 60);
  if (error) {
    console.error("Unable to create a private member avatar URL.", error);
    return null;
  }
  return data.signedUrl;
}

export async function signedAvatarUrls(client: SupabaseClient, values: Array<{ id: string; avatar_url: string | null }>) {
  const paths = Array.from(new Set(values.map((value) => getAvatarStoragePath(value.avatar_url)).filter((path): path is string => Boolean(path))));
  if (!paths.length) return new Map<string, string>();
  const { data, error } = await client.storage.from("member-avatars").createSignedUrls(paths, 60 * 60);
  if (error) {
    console.error("Unable to create private member avatar URLs.", error);
    return new Map<string, string>();
  }
  const urlByPath = new Map((data || []).flatMap((item) => item.path && item.signedUrl ? [[item.path, item.signedUrl] as const] : []));
  return new Map(values.flatMap((value) => {
    const path = getAvatarStoragePath(value.avatar_url);
    const url = path ? urlByPath.get(path) : undefined;
    return url ? [[value.id, url] as const] : [];
  }));
}
