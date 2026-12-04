import dns from "node:dns";
dns.setServers(["8.8.8.8", "1.1.1.1"]);

import { MongoClient } from "mongodb";

const uri = process.env.MONGODB_URI!;
const g = globalThis as unknown as { _mongo?: Promise<MongoClient> };

export const mongo = (g._mongo ??= new MongoClient(uri).connect());

export async function db() {
  return (await mongo).db("calendar");
}