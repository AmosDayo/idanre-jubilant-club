import { count, seal } from "@/app/dashboard/elections/ballot";

const rsa = { name: "RSA-OAEP", hash: "SHA-256" };
export function electionCustodyConfigured() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export function managedElectionSetupEnabled() {
  return process.env.ELECTION_MANAGED_KEYS_ENABLED === "true" && electionCustodyConfigured();
}

export async function generateManagedElectionKey() {
  const pair = await crypto.subtle.generateKey(
    { ...rsa, modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]) },
    true,
    ["encrypt", "decrypt"],
  );
  const publicKey = Buffer.from(await crypto.subtle.exportKey("spki", pair.publicKey)).toString("base64");
  const privateKey = Buffer.from(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
  try {
    return { publicKey, privateKey: privateKey.toString("base64") };
  } finally {
    privateKey.fill(0);
  }
}

export type ManagedElectionMaterial = {
  publicKey: string;
  privateKey: string;
  candidates: string[];
  envelopes: string[];
};

export async function countManagedElection(id: string, material: ManagedElectionMaterial) {
  const { publicKey, candidates, envelopes } = material;
  const privateKey = Buffer.from(material.privateKey, "base64");
  try {
    const key = await crypto.subtle.importKey("pkcs8", privateKey, rsa, false, ["decrypt"]);
    const probeChoice = "abstain";
    const probe = await seal(publicKey, id, probeChoice);
    const probeCount = await count(key, id, [], [probe]);
    if (probeCount[probeChoice] !== 1) throw Error("Election key verification failed.");
    return await count(key, id, candidates, envelopes);
  } finally {
    privateKey.fill(0);
  }
}
