import { beforeEach, expect, it, vi } from "vitest";
import { memoryFirestore } from "@/tests/memory-firestore";
vi.mock("server-only", () => ({}));
const state = vi.hoisted(() => ({ store: null as ReturnType<typeof memoryFirestore> | null }));
vi.mock("@/lib/server/firebase-admin", () => ({ adminDb: () => state.store!.db }));
vi.mock("@/lib/server/rfid/auth", () => ({ requireAdmin: async () => "admin" }));
import { GET as review } from "./review/route";
import { GET as daily } from "./daily/route";

const set = (path: string, value: Record<string, unknown>) => state.store!.data.set(path, value);
beforeEach(() => {
  state.store = memoryFirestore();
  set("persons/p1", { name: "Official One" });
  set("unverifiedPersons/u1", { name: "Pending One" });
  set("receiptReviews/r1", { confirmedReference: "REF-1" });
  // Two rows for p1 put the same profile in one batched read twice.
  for (const [id, personId, receiptId, at] of [["a", "p1", "r1", 3], ["b", "u1", null, 2], ["c", "p1", null, 1], ["d", "gone", null, 0]] as const) {
    set(`charges/ch-${id}`, { kind: "daily_session", personId, createdAt: at, activePaymentRequestId: `pay-${id}` });
    set(`paymentRequests/pay-${id}`, { chargeId: `ch-${id}`, personId, receiptId, submittedAt: at, method: receiptId ? "gcash" : "cash", status: "pending", gcashReferenceSnapshot: null });
  }
});

it("matches each payment review row to its own charge, customer and receipt reference", async () => {
  const { records } = await (await review(new Request("https://test/api?kind=daily_session"))).json();
  expect(records.map((row: { payment: { id: string }; customer: { name: string }; charge: { personId: string }; gcashReference: string | null }) =>
    [row.payment.id, row.charge.personId, row.customer.name, row.gcashReference])).toEqual([
    ["pay-a", "p1", "Official One", "REF-1"], ["pay-b", "u1", "Pending One", null], ["pay-c", "p1", "Official One", null], ["pay-d", "gone", "Deleted customer", null]]);
});

it("matches each daily charge row to its own payment, customer and receipt reference", async () => {
  const { charges } = await (await daily(new Request("https://test/api"))).json();
  expect(charges.map((row: { id: string; customerName: string; receiptId: string | null; gcashReference: string | null; paymentMethod: string }) =>
    [row.id, row.customerName, row.receiptId, row.gcashReference, row.paymentMethod])).toEqual([
    ["ch-a", "Official One", "r1", "REF-1", "gcash"], ["ch-b", "Pending One", null, null, "cash"],
    ["ch-c", "Official One", null, null, "cash"], ["ch-d", "Deleted customer", null, null, "cash"]]);
});
