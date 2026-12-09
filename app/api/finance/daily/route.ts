import { requireAdmin } from "@/lib/server/rfid/auth";
import { ApiError, handleApi, json, readBody } from "@/lib/server/rfid/http";
import { confirmDailyCash } from "@/lib/server/daily-charges";
import { documentId } from "@/lib/server/rfid/validation";
import { adminDb } from "@/lib/server/firebase-admin";
import type { PaymentRequest } from "@/lib/finance/contracts";
export const runtime = "nodejs";
export async function POST(request: Request) {
  return handleApi(async () => {
    const actorId = await requireAdmin(request), body = await readBody(request);
    if (body.reviewed !== true) throw new ApiError(400, "cash-review-required");
    return json(await confirmDailyCash(actorId, documentId(body.chargeId), body.expectedAmountMinor));
  });
}
export async function GET(request: Request) {
  return handleApi(async () => {
    await requireAdmin(request);
    const db = adminDb();
    const params = new URL(request.url).searchParams;
    if (params.has("chargeId")) {
      const chargeId = documentId(params.get("chargeId"));
      const charge = (await db.doc(`charges/${chargeId}`).get()).data();
      if (charge?.kind !== "daily_session") throw new ApiError(404, "daily-charge-unavailable");
      const rows = await db.collection("paymentRequests").where("chargeId", "==", chargeId).get();
      const payments = rows.docs.map(doc => ({ ...doc.data(), id: doc.id }) as PaymentRequest);
      payments.sort((a, b) => Number(b.submittedAt) - Number(a.submittedAt) || b.id.localeCompare(a.id));
      return json({ payments });
    }
    let query = db.collection("charges").where("kind", "==", "daily_session").orderBy("createdAt", "desc").orderBy("__name__", "desc");
    const cursor = new URL(request.url).searchParams.get("cursor");
    if (cursor) {
      const doc = await db.doc(`charges/${documentId(cursor)}`).get();
      if (doc.data()?.kind !== "daily_session") throw new ApiError(400, "invalid-cursor");
      query = query.startAfter(doc);
    }
    const rows = await query.limit(51).get(), page = rows.docs.slice(0, 50);
    // Two batched reads for the whole page instead of up to four sequential reads per row.
    const rowsData = page.map(doc => doc.data()), paymentIds = rowsData.map(charge => charge.confirmedPaymentRequestId ?? charge.activePaymentRequestId ?? null);
    const first = page.length ? await db.getAll(...rowsData.map(charge => db.doc(`persons/${charge.personId}`)),
      ...paymentIds.flatMap(id => id ? [db.doc(`paymentRequests/${id}`)] : [])) : [];
    let next = page.length;
    const payments = paymentIds.map(id => id ? first[next++].data() : undefined);
    const reviewIds = payments.flatMap(payment => payment?.receiptId ? [payment.receiptId as string] : []);
    const missing = rowsData.filter((_, index) => !first[index].exists).map(charge => charge.personId as string);
    const second = reviewIds.length + missing.length ? await db.getAll(...reviewIds.map(id => db.doc(`receiptReviews/${id}`)), ...missing.map(id => db.doc(`unverifiedPersons/${id}`))) : [];
    const reviews = new Map(reviewIds.map((id, index) => [id, second[index].data()]));
    const pendingNames = new Map(missing.map((id, index) => [id, second[reviewIds.length + index].data()?.name]));
    const charges = page.map((doc, index) => {
      const charge = rowsData[index], payment = payments[index];
      const review = payment?.receiptId ? reviews.get(payment.receiptId) : null;
      const person = { name: first[index].data()?.name ?? pendingNames.get(charge.personId) };
      return { ...charge, id: doc.id, customerName: person?.name ?? "Deleted customer", receiptId: payment?.receiptId ?? null, paymentMethod: payment?.method ?? null, paymentAccountSnapshot: payment?.paymentAccountSnapshot ?? null, paymentStatus: payment?.status ?? null,
        gcashReference: review?.confirmedReference ?? review?.extractedReference ?? payment?.gcashReferenceSnapshot ?? null };
    });
    return json({ charges, nextCursor: rows.size > 50 ? page.at(-1)!.id : null });
  });
}
