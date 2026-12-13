const rsa = { name: "RSA-OAEP", hash: "SHA-256" };
const encode = (value: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(value)));
const decode = (value: string) =>
  Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
const utf = (s: string) => new TextEncoder().encode(s);
async function protector(password: string, salt: Uint8Array<ArrayBuffer>) {
  if (password.length < 16)
    throw Error("Choose a passphrase of at least 16 characters.");
  const input = await crypto.subtle.importKey(
    "raw",
    utf(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" },
    input,
    { name: "AES-GCM", length: 256 },
    false,
    ["wrapKey", "unwrapKey"],
  );
}
export async function prepare(password: string) {
  const pair = await crypto.subtle.generateKey(
    { ...rsa, modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]) },
    true,
    ["encrypt", "decrypt"],
  );
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const publicKey = encode(
    await crypto.subtle.exportKey("spki", pair.publicKey),
  );
  const sealed = await crypto.subtle.wrapKey(
    "pkcs8",
    pair.privateKey,
    await protector(password, salt),
    { name: "AES-GCM", iv, additionalData: utf(publicKey) },
  );
  return JSON.stringify({
    publicKey,
    salt: encode(salt.buffer),
    iv: encode(iv.buffer),
    sealed: encode(sealed),
  });
}
export async function unlock(
  file: string,
  password: string,
  expected?: string,
) {
  try {
    const { publicKey, salt, iv, sealed } = JSON.parse(file);
    if (expected && publicKey !== expected) throw Error();
    const key = await crypto.subtle.unwrapKey(
      "pkcs8",
      decode(sealed),
      await protector(password, decode(salt)),
      { name: "AES-GCM", iv: decode(iv), additionalData: utf(publicKey) },
      rsa,
      false,
      ["decrypt"],
    );
    const test = await seal(publicKey, "test", "check");
    if ((await open(key, "test", test)) !== "check") throw Error();
    return { publicKey, key };
  } catch {
    throw Error("Check the election key file and passphrase.");
  }
}
export async function seal(key: string, id: string, choice: string) {
  const pub = await crypto.subtle.importKey("spki", decode(key), rsa, false, [
    "encrypt",
  ]);
  return encode(
    await crypto.subtle.encrypt(
      { name: rsa.name, label: utf(id) },
      pub,
      utf(choice),
    ),
  );
}
async function open(key: CryptoKey, id: string, value: string) {
  return new TextDecoder().decode(
    await crypto.subtle.decrypt(
      { name: rsa.name, label: utf(id) },
      key,
      decode(value),
    ),
  );
}
export async function count(
  key: CryptoKey,
  id: string,
  candidates: string[],
  envelopes: string[],
) {
  const counts: Record<string, number> = Object.fromEntries(
    [...candidates, "invalid", "abstain"].map((k) => [k, 0]),
  );
  for (const envelope of envelopes) {
    let choice = "invalid";
    try {
      choice = await open(key, id, envelope);
    } catch {}
    counts[
      candidates.includes(choice) || choice === "abstain" ? choice : "invalid"
    ]++;
  }
  return counts;
}
