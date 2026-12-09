import { customerPaymentOptions } from "@/lib/server/payment-methods";
import { adminDb } from "@/lib/server/firebase-admin";
import { attendanceIntent, onlyFields, resolveAccountPhone } from "@/lib/server/attendance-request";
import { ApiError, handleApi, json, readBody } from "@/lib/server/rfid/http";
import { publicCaller, publicRateLimiter } from "@/lib/server/public-rate-limit";
import { effectiveMemberStatusAt } from "@/lib/member-status";
import { dailyChargeId } from "@/lib/server/daily-charges";
import { snapshotRate } from "@/lib/finance/rules";
import type { GymSettings } from "@/lib/finance/contracts";
import { STALE_SESSION_MS } from "@/lib/server/attendance";
import { receiptsOffered } from "@/lib/server/receipt-store";
import { checkinCoaching, settleDuePackages } from "@/lib/server/coaching";

export const runtime = "nodejs";
export async function POST(request: Request) {
  return handleApi(async () => {
    const caller = publicCaller(request);
    publicRateLimiter.consume(caller, "lookup");
    const body = await readBody(request, 4096);
    onlyFields(body, ["phone", "intent"]);
    const phone = await resolveAccountPhone(body.phone, caller);
    const intent = attendanceIntent(body.intent);
    const db = adminDb();
    // Independent reads go out together: each one waited for the last before.
    const [official, pending, settingsDoc] = await Promise.all([db.collection("persons").where("phone", "==", phone).limit(1).get(),
      db.collection("unverifiedPersons").where("phone", "==", phone).limit(1).get(), db.doc("gymSettings/finance").get()]);
    const unverified = official.empty && !pending.empty, snapshot = official.empty ? pending : official;
    const settings = settingsDoc.data() as GymSettings | undefined;
    const enabled = settings?.financialCutoverAt && settings.financialCutoverAt <= Date.now();
    const [gcashAvailable, options] = enabled ? await Promise.all([receiptsOffered(), customerPaymentOptions()]) : [false, { paymentAccounts: [], paymentRevision: 0 }];
    const pricing = enabled ? { dailyRates: { studentDailyMinor: settings.studentDailyMinor, regularDailyMinor: settings.regularDailyMinor,
      studentMonthlyMinor: settings.studentMonthlyMinor ?? null, regularMonthlyMinor: settings.regularMonthlyMinor ?? null, ...options, gcashAvailable } } : {};
    if (snapshot.empty) return json({ person: null, ...pricing });
    const doc = snapshot.docs[0];
    const person = doc.data();
    if (person.deletingAt != null) throw new ApiError(409, "person-unavailable");
    // An automatic start may just have added the membership month, so read the profile again.
    const membership = !unverified && await settleDuePackages(doc.id) ? (await db.doc(`persons/${doc.id}`).get()).data()! : person;
    const coaching = unverified ? null : await checkinCoaching(doc.id);
    const result = { id: doc.id, name: person.name, type: membership.type, status: membership.status,
      membershipExpiryMs: membership.membershipExpiry?.toMillis() ?? null, visitCount: person.visitCount,
      ...(coaching ? { coaching } : {}),
      rateCategory: person.rateCategory === "student" || person.rateCategory === "regular" ? person.rateCategory : null,
      ...(unverified ? { unverified: true } : {}) };
    // Recheck the expected session inside the checkout transaction.
    if (intent === "checkout") {
      const state = (await db.doc(`${unverified ? "unverifiedAttendanceState" : "attendanceState"}/${doc.id}`).get()).data();
      return json({ person: result, expectedLogId: state?.openLogId ?? null });
    }
    // An approved package starts at this check-in and its membership month covers the visit.
    if (enabled && coaching?.status !== "approved" && (membership.type !== "member" || effectiveMemberStatusAt({ type: membership.type, status: membership.status, membershipExpiry: membership.membershipExpiry ?? null }, Date.now()) !== "active")) {
      const [stateDoc, chargeDoc] = await Promise.all([db.doc(`${unverified ? "unverifiedAttendanceState" : "attendanceState"}/${doc.id}`).get(),
        db.doc(`charges/${dailyChargeId(doc.id, Date.now())}`).get()]);
      const state = stateDoc.data(), charge = chargeDoc.data();
      const open = state?.openLogId ? (await db.doc(`${unverified ? "unverifiedAttendanceLogs" : "attendanceLogs"}/${state.openLogId}`).get()).data() : null;
      if (!charge && (!open || open.checkOutAt !== null || Date.now() - open.checkInAt.toMillis() >= STALE_SESSION_MS)) {
        let amountMinor: number | null = null;
        try { amountMinor = snapshotRate(settings, person.rateCategory, "daily_session").amountMinor; } catch { /* Unclassified: admin action is required. */ }
        return json({ person: result, ...pricing, paymentDue: { amountMinor, expiredMember: person.type === "member", ...options, gcashAvailable } });
      }
    }
    return json({ person: result, ...pricing });
  }, "qr-lookup");
}
