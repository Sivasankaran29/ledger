import { createHash } from "node:crypto";
import type { Txn } from "./finance";

export async function txnHash(userId: number, t: Pick<Txn, "date" | "amount" | "merchant" | "type">) {
  return createHash("sha256").update(`${userId}|${t.date}|${t.amount}|${t.type}|${t.merchant.toLowerCase()}`).digest("hex").slice(0, 32);
}
