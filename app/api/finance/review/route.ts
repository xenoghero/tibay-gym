import { requireAdmin } from "@/lib/server/rfid/auth";
import { ApiError, handleApi, json, readBody } from "@/lib/server/rfid/http";
import { adminDb } from "@/lib/server/firebase-admin";
import { documentId } from "@/lib/server/rfid/validation";
import { decidePayment, paymentReviewPreview } from "@/lib/server/purchases";
export const runtime = "nodejs";
export async function GET(request: Request) {
  return handleApi(async () => {
    await requireAdmin(request); const params = new URL(request.url).searchParams;
    if (params.has("id")) return json(await paymentReviewPreview(documentId(params.get("id"))));
    const kind = params.get("kind") ?? "membership";
    if (kind !== "membership" && kind !== "daily_session") throw new ApiError(400, "invalid-filter");
    const db = adminDb(); let query = db.collection("paymentRequests").orderBy("submittedAt", "desc").orderBy("__name__", "desc");
    const cursor = params.get("cursor");
    if (cursor) { const doc = await db.doc(`paymentRequests/${documentId(cursor)}`).get(); if (!doc.exists) throw new ApiError(400, "invalid-cursor"); query = query.startAfter(doc); }
    const rows = await query.limit(51).get(), page = rows.docs.slice(0, 50);
    // Two batched reads for the whole page instead of up to four sequential reads per row.
    const payments = page.map(doc => doc.data()), reviewIds = payments.flatMap(payment => payment.receiptId ? [payment.receiptId] : []);
    const first = page.length ? await db.getAll(...payments.flatMap(payment => [db.doc(`charges/${payment.chargeId}`), db.doc(`persons/${payment.personId}`)]),
      ...reviewIds.map(id => db.doc(`receiptReviews/${id}`))) : [];
    const missing = payments.filter((_, index) => !first[index * 2 + 1].exists).map(payment => payment.personId);
    const pending = missing.length ? await db.getAll(...missing.map(id => db.doc(`unverifiedPersons/${id}`))) : [];
    const reviews = new Map(reviewIds.map((id, index) => [id, first[page.length * 2 + index].data()]));
    const pendingNames = new Map(missing.map((id, index) => [id, pending[index].data()?.name]));
    const records = page.map((doc, index) => {
      const payment = payments[index], charge = first[index * 2].data(), review = payment.receiptId ? reviews.get(payment.receiptId) : null;
      const name = first[index * 2 + 1].data()?.name ?? pendingNames.get(payment.personId);
      return { payment: { ...payment, id: doc.id }, charge, customer: { id: payment.personId, name: name ?? "Deleted customer" },
        gcashReference: review?.confirmedReference ?? review?.extractedReference ?? payment.gcashReferenceSnapshot ?? null };
    });
    return json({ records: records.filter(row => kind === "daily_session" ? row.charge?.kind === "daily_session" : row.charge?.kind !== "daily_session"), nextCursor: rows.size > 50 ? page.at(-1)!.id : null });
  });
}
export async function POST(request: Request) {
  return handleApi(async () => json(await decidePayment(await requireAdmin(request), await readBody(request, 4096))));
}
