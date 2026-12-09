import "server-only";
import { adminAuth, adminDb } from "@/lib/server/firebase-admin";
import { ENTRANCE_DEVICE_ID, type RfidDevice } from "@/lib/rfid/models";
import { ApiError, bearer } from "./http";
import { credentialMatches } from "./validation";
import { throttle } from "./rate-limit";

/** Verifies a Firebase ID token (revocation included) and returns its user ID. */
export async function verifiedUid(request: Request, scope: string): Promise<string> {
  const token = bearer(request);
  await throttle(scope, 120);
  try { return (await adminAuth().verifyIdToken(token, true)).uid; }
  catch { throw new ApiError(401, "unauthorized"); }
}

export async function requireAdmin(request: Request): Promise<string> {
  const allowedUid = process.env.FIREBASE_ADMIN_ALLOWED_UID;
  if (!allowedUid) throw new Error("Allowed admin UID is not configured");
  const uid = await verifiedUid(request, "admin-auth");
  if (uid !== allowedUid) throw new ApiError(403, "admin-required");
  // Both server authorization and browser rules use the same deployed identity.
  const config = await adminDb().doc("_serverConfig/admin").get();
  if (config.data()?.uid !== allowedUid) throw new Error("Admin rules identity is not synchronized");
  return uid;
}

export async function requireDevice(request: Request): Promise<{ id: string; device: RfidDevice }> {
  const secret = bearer(request);
  // One scanner only. Unknown headers cannot allocate unbounded throttle buckets.
  const counted = throttle("device-auth", 120);
  if (request.headers.get("x-rfid-device-id") !== ENTRANCE_DEVICE_ID) { await counted; throw new ApiError(401, "unauthorized"); }
  // The budget check and the device read run together; a spent budget still rejects first.
  const [, snapshot] = await Promise.all([counted, adminDb().doc(`rfidDevices/${ENTRANCE_DEVICE_ID}`).get()]);
  const device = snapshot.data() as RfidDevice | undefined;
  if (!device || !device.enabled || !credentialMatches(ENTRANCE_DEVICE_ID, secret, device.credentialHash)) {
    throw new ApiError(401, "unauthorized");
  }
  await throttle(`device:${ENTRANCE_DEVICE_ID}`, 60);
  return { id: ENTRANCE_DEVICE_ID, device };
}

// Future mutation transactions must re-read this document so disable/rotation
// conflicts with an in-flight mutation rather than accepting a stale identity.
export function assertDeviceCurrent(request: Request, current: RfidDevice | undefined): void {
  if (!current?.enabled || !credentialMatches(ENTRANCE_DEVICE_ID, bearer(request), current.credentialHash)) {
    throw new ApiError(401, "unauthorized");
  }
}
