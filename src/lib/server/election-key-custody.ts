import { timingSafeEqual } from "node:crypto";
import { getVercelOidcToken } from "@vercel/oidc";
import { ExternalAccountClient } from "google-auth-library";
import { count, seal } from "@/app/dashboard/elections/ballot";

const rsa = { name: "RSA-OAEP", hash: "SHA-256" };
const scope = "https://www.googleapis.com/auth/cloudkms";

function identityProvider() {
  const value = process.env.ELECTION_KMS_IDENTITY_PROVIDER;
  return value && /^projects\/[0-9]+\/locations\/global\/workloadIdentityPools\/[a-z0-9-]+\/providers\/[a-z0-9-]+$/.test(value) ? value : null;
}

function serviceAccount() {
  const value = process.env.ELECTION_KMS_SERVICE_ACCOUNT;
  return value && /^[a-z0-9-]+@[a-z0-9-]+\.iam\.gserviceaccount\.com$/.test(value) ? value : null;
}

function keyResource() {
  const key = process.env.ELECTION_KMS_KEY;
  return key && /^projects\/[a-zA-Z0-9_-]+\/locations\/[a-zA-Z0-9_-]+\/keyRings\/[a-zA-Z0-9_-]+\/cryptoKeys\/[a-zA-Z0-9_-]+$/.test(key) ? key : null;
}

export function electionCustodyConfigured() {
  return Boolean(keyResource() && identityProvider() && serviceAccount() && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export function managedElectionSetupEnabled() {
  return process.env.ELECTION_MANAGED_KEYS_ENABLED === "true" && electionCustodyConfigured();
}

async function requestKms(
  operation: "encrypt" | "decrypt",
  field: "plaintext" | "ciphertext",
  value: string,
  publicKey: string,
) {
  const key = keyResource();
  const provider = identityProvider();
  const account = serviceAccount();
  if (!key || !provider || !account) throw Error("Election key custody is unavailable.");
  const client = ExternalAccountClient.fromJSON({
    type: "external_account",
    audience: `//iam.googleapis.com/${provider}`,
    subject_token_type: "urn:ietf:params:oauth:token-type:jwt",
    token_url: "https://sts.googleapis.com/v1/token",
    service_account_impersonation_url: `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${account}:generateAccessToken`,
    subject_token_supplier: {
      getSubjectToken: () => getVercelOidcToken({ audience: `https://iam.googleapis.com/${provider}` }),
    },
    scopes: [scope],
  });
  if (!client) throw Error("Election key custody authentication is unavailable.");
  const { data } = await client.request<{ plaintext?: string; ciphertext?: string }>({
    url: `https://cloudkms.googleapis.com/v1/${key}:${operation}`,
    method: "POST",
    data: {
      [field]: value,
      additionalAuthenticatedData: Buffer.from(publicKey).toString("base64"),
    },
    timeout: 10000,
  });
  const result = operation === "encrypt" ? data.ciphertext : data.plaintext;
  if (!result) throw Error("Election key custody returned an empty response.");
  return result;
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
    const wrappedKey = await requestKms("encrypt", "plaintext", privateKey.toString("base64"), publicKey);
    const verifiedKey = Buffer.from(await requestKms("decrypt", "ciphertext", wrappedKey, publicKey), "base64");
    try {
      if (verifiedKey.length !== privateKey.length || !timingSafeEqual(verifiedKey, privateKey))
        throw Error("Election key custody verification failed.");
    } finally {
      verifiedKey.fill(0);
    }
    return { publicKey, wrappedKey };
  } finally {
    privateKey.fill(0);
  }
}

export type ManagedElectionMaterial = {
  publicKey: string;
  wrappedKey: string;
  candidates: string[];
  envelopes: string[];
};

export async function countManagedElection(id: string, material: ManagedElectionMaterial) {
  const { publicKey, wrappedKey, candidates, envelopes } = material;
  const privateKey = Buffer.from(await requestKms("decrypt", "ciphertext", wrappedKey, publicKey), "base64");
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
