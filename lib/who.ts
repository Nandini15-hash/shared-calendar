import { auth } from "@/auth";

// API_KEYS format: "key1:userA@gmail.com,key2:userB@gmail.com"
function keyMap(): Map<string, string> {
  const m = new Map<string, string>();
  for (const pair of (process.env.API_KEYS ?? "").split(",")) {
    const i = pair.indexOf(":");
    if (i > 0) m.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
  }
  return m;
}

// Returns the caller's email, or null if not allowed.
export async function whoIs(req: Request): Promise<string | null> {
  const header = req.headers.get("authorization");
  if (header?.startsWith("Bearer ")) {
    return keyMap().get(header.slice(7).trim()) ?? null;
  }
  const session = await auth();
  return session?.user?.email ?? null;
}