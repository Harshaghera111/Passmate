// demo.js — One-click demo login (no OTP / SMS required) + demo data seeding
// Mints Firebase custom tokens for deterministic demo UIDs and seeds the
// Firestore profile/documents so every role has something to show immediately.
//
// The minted custom token carries the `demo: true` claim, which is accepted by
// `isDemoCaller()` in firestore.rules (custom claims can only be set with the
// Admin SDK, so clients cannot forge this).
import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { getAdminDb, getAdminAuth } from '../firebaseAdmin.js';

const router = Router();

const HOSTEL = 'Cauvery Boys Hostel';
const DEMO_STUDENT_UID = 'demo-student';
const SEED_VERSION = 1;

/**
 * Canonical demo accounts. Keep the profile details in sync with
 * DEFAULT_DEMO_PROFILES in frontend/src/services/authService.ts.
 */
export const DEMO_ROLES = {
  student: {
    uid: 'demo-student',
    phone: '+917620981982',
    profile: {
      name: 'Harsh Verma',
      usn: '1DS22CS042',
      room: 'A-204',
      hostel: HOSTEL,
      parentEmail: 'parent.demo@passmate.dev',
      parentPhone: '9000000002',
    },
  },
  warden: {
    uid: 'demo-warden',
    phone: '+919845001234',
    profile: {
      name: 'Dr. Ramesh Kumar',
      hostel: HOSTEL,
    },
  },
  guard: {
    uid: 'demo-guard',
    phone: '+919900012345',
    profile: {
      name: 'Suresh Babu',
      hostel: HOSTEL,
    },
  },
  admin: {
    uid: 'demo-admin',
    phone: '+919000000001',
    profile: {
      name: 'System Admin',
    },
  },
  parent: {
    uid: 'demo-parent',
    phone: '+919000000002',
    profile: {
      name: 'Ramesh Verma (Parent)',
      hostel: HOSTEL,
    },
  },
};

// Extra demo students so warden / admin screens have more than one row.
const EXTRA_STUDENTS = [
  {
    uid: 'demo-student-2',
    phone: '+919845012346',
    name: 'Aarav Sharma',
    usn: '1DS22CS043',
    room: 'A-206',
    hostel: HOSTEL,
    parentPhone: '9000000002',
  },
  {
    uid: 'demo-student-3',
    phone: '+919845012347',
    name: 'Priya Nair',
    usn: '1DS22CS044',
    room: 'B-112',
    hostel: HOSTEL,
    parentPhone: '9000000002',
  },
];

const SEED_PASS_IDS = [
  'demo-pass-pending',
  'demo-pass-parent-approved',
  'demo-pass-approved',
  'demo-pass-active',
  'demo-pass-late',
  'demo-pass-returned',
  'demo-pass-late-returned',
  'demo-pass-rejected',
  'demo-pass-parent-rejected',
];

const SEED_LOG_IDS = [
  'demo-log-1',
  'demo-log-2',
  'demo-log-3',
  'demo-log-4',
  'demo-log-5',
  'demo-log-6',
  'demo-log-7',
  'demo-log-8',
];

const SEED_INVITE_PHONE = '+919812345678';

function hasFirebaseCredentials() {
  return !!(
    process.env.FIREBASE_SERVICE_ACCOUNT_KEY ||
    (process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) ||
    process.env.GOOGLE_APPLICATION_CREDENTIALS ||
    process.env.K_SERVICE ||
    process.env.GAE_INSTANCE
  );
}

function demoDisabled(_req, res, next) {
  if (process.env.DEMO_MODE === 'off' || process.env.VITE_ENABLE_DEMO_LOGIN === 'false') {
    return res.status(404).json({ error: 'Demo login is disabled' });
  }
  next();
}

function iso(value) {
  if (!value) return null;
  try {
    if (typeof value.toDate === 'function') return value.toDate().toISOString();
    return new Date(value).toISOString();
  } catch {
    return null;
  }
}

/** Ensure the deterministic demo user profile document exists with the right role/profile. */
async function ensureDemoUserDoc(adminDb, role, { overwrite = false } = {}) {
  const spec = DEMO_ROLES[role];
  const ref = adminDb.collection('users').doc(spec.uid);
  const snap = await ref.get();
  const now = new Date();
  const base = {
    uid: spec.uid,
    phone: spec.phone,
    role,
    isDemo: true,
    suspended: false,
    profileComplete: true,
    ...spec.profile,
    updatedAt: now,
  };

  if (overwrite || !snap.exists) {
    await ref.set({
      ...base,
      createdAt: snap.exists ? (snap.data().createdAt ?? now) : now,
    });
  } else {
    await ref.set(base, { merge: true });
  }
}

/** Create (or reuse) an unused parent approval token for a demo student's pass. */
async function ensureParentToken(adminDb, passId, studentId) {
  const ref = adminDb.collection('pass_secrets').doc(passId);
  const snap = await ref.get();
  const existing = snap.exists ? snap.data() : null;
  if (existing?.parentToken && existing.parentTokenUsed !== true && existing.studentId === studentId) {
    return existing.parentToken;
  }
  const now = new Date();
  const parentToken = randomUUID();
  await ref.set({
    passId,
    parentToken,
    parentTokenUsed: false,
    studentId,
    createdAt: now,
    rotatedAt: now,
  });
  return parentToken;
}

/**
 * Write (or restore) the canonical demo documents: extra students, the nine
 * sample passes, their parent tokens, audit logs, a sample invite and settings.
 *
 * Runs on every demo login so each role always starts with the full set of
 * demo data (fresh timestamps, demo-pass-pending back to "pending", etc.).
 * Passes created during a demo session are NOT touched here — only
 * cleanupDemoExtras() (called by /api/demo/reset) removes them.
 */
async function ensureDemoSeed(adminDb) {
  const markerRef = adminDb.collection('settings').doc('demoSeed');
  const now = new Date();
  const hours = (n) => new Date(now.getTime() + n * 60 * 60 * 1000);
  const days = (n) => new Date(now.getTime() + n * 24 * 60 * 60 * 1000);
  const batch = adminDb.batch();

  // Extra students (visible in warden/admin students lists and emergency lookup)
  for (const s of EXTRA_STUDENTS) {
    batch.set(adminDb.collection('users').doc(s.uid), {
      uid: s.uid,
      phone: s.phone,
      role: 'student',
      isDemo: true,
      suspended: false,
      profileComplete: true,
      name: s.name,
      usn: s.usn,
      room: s.room,
      hostel: s.hostel,
      parentEmail: 'parent.demo@passmate.dev',
      parentPhone: s.parentPhone,
      createdAt: days(10),
      updatedAt: now,
    });
  }

  const student = DEMO_ROLES.student.profile;
  const passBase = {
    hostel: HOSTEL,
    reasonDetail: '',
    parentApprovedAt: null,
    wardenApproved: null,
    qrData: null,
  };

  const passes = [
    {
      id: 'demo-pass-pending',
      studentId: 'demo-student',
      studentName: student.name,
      usn: student.usn,
      room: student.room,
      reason: 'home_visit',
      reasonDetail: 'Going home for the weekend',
      destination: 'Bengaluru',
      outTime: hours(2),
      expectedReturn: days(2),
      status: 'pending',
      parentApproved: null,
      wardenApproved: null,
      createdAt: new Date(now.getTime() - 30 * 60 * 1000),
    },
    {
      id: 'demo-pass-parent-approved',
      studentId: 'demo-student',
      studentName: student.name,
      usn: student.usn,
      room: student.room,
      reason: 'medical',
      reasonDetail: 'Dental appointment at City Hospital',
      destination: 'City Hospital',
      outTime: hours(1),
      expectedReturn: hours(6),
      status: 'parent_approved',
      parentApproved: true,
      parentApprovedAt: hours(-1),
      wardenApproved: null,
      createdAt: hours(-2),
    },
    {
      id: 'demo-pass-approved',
      studentId: 'demo-student-2',
      studentName: 'Aarav Sharma',
      usn: '1DS22CS043',
      room: 'A-206',
      reason: 'event',
      reasonDetail: 'Inter-college hackathon at RV College',
      destination: 'RV College, Bengaluru',
      outTime: hours(1),
      expectedReturn: hours(9),
      status: 'approved',
      parentApproved: true,
      parentApprovedAt: hours(-4),
      wardenApproved: true,
      wardenApprovedAt: hours(-3),
      wardenId: 'demo-warden',
      wardenNote: 'Approved. Return before hostel curfew.',
      approvedAt: hours(-3),
      approvedBy: 'demo-warden',
      qrData: 'passmate:demo-pass-approved',
      createdAt: days(-1),
    },
    {
      id: 'demo-pass-active',
      studentId: 'demo-student-3',
      studentName: 'Priya Nair',
      usn: '1DS22CS044',
      room: 'B-112',
      reason: 'personal',
      reasonDetail: 'Bank work and shopping',
      destination: 'MG Road',
      outTime: hours(-2),
      expectedReturn: hours(2),
      status: 'active',
      parentApproved: true,
      parentApprovedAt: hours(-5),
      wardenApproved: true,
      wardenApprovedAt: hours(-4),
      wardenId: 'demo-warden',
      wardenNote: 'Approved.',
      approvedAt: hours(-4),
      approvedBy: 'demo-warden',
      exitTime: hours(-2),
      exitMarkedBy: 'demo-guard',
      qrData: 'passmate:demo-pass-active',
      createdAt: days(-1),
    },
    {
      id: 'demo-pass-late',
      studentId: 'demo-student-2',
      studentName: 'Aarav Sharma',
      usn: '1DS22CS043',
      room: 'A-206',
      reason: 'home_visit',
      reasonDetail: "Sister's birthday at home",
      destination: 'Mysuru',
      outTime: hours(-8),
      expectedReturn: hours(-2), // overdue → shows as late return
      status: 'active',
      parentApproved: true,
      parentApprovedAt: hours(-12),
      wardenApproved: true,
      wardenApprovedAt: hours(-10),
      wardenId: 'demo-warden',
      wardenNote: 'Approved for one day.',
      approvedAt: hours(-10),
      approvedBy: 'demo-warden',
      exitTime: hours(-8),
      exitMarkedBy: 'demo-guard',
      qrData: 'passmate:demo-pass-late',
      createdAt: days(-2),
    },
    {
      id: 'demo-pass-returned',
      studentId: 'demo-student',
      studentName: student.name,
      usn: student.usn,
      room: student.room,
      reason: 'home_visit',
      reasonDetail: 'Family function',
      destination: 'Hubballi',
      outTime: days(-5),
      expectedReturn: days(-3),
      status: 'returned',
      parentApproved: true,
      parentApprovedAt: days(-5),
      wardenApproved: true,
      wardenApprovedAt: days(-5),
      wardenId: 'demo-warden',
      wardenNote: 'Approved.',
      approvedAt: days(-5),
      approvedBy: 'demo-warden',
      exitTime: days(-5),
      entryTime: days(-3),
      actualReturn: days(-3),
      isLate: false,
      exitMarkedBy: 'demo-guard',
      entryMarkedBy: 'demo-guard',
      qrData: 'passmate:demo-pass-returned',
      createdAt: days(-6),
    },
    {
      id: 'demo-pass-late-returned',
      studentId: 'demo-student-3',
      studentName: 'Priya Nair',
      usn: '1DS22CS044',
      room: 'B-112',
      reason: 'personal',
      reasonDetail: "Friend's wedding",
      destination: 'Mangaluru',
      outTime: days(-9),
      expectedReturn: days(-8),
      status: 'returned',
      parentApproved: true,
      parentApprovedAt: days(-9),
      wardenApproved: true,
      wardenApprovedAt: days(-9),
      wardenId: 'demo-warden',
      wardenNote: 'Approved.',
      approvedAt: days(-9),
      approvedBy: 'demo-warden',
      exitTime: days(-9),
      entryTime: days(-7),
      actualReturn: days(-7),
      isLate: true,
      exitMarkedBy: 'demo-guard',
      entryMarkedBy: 'demo-guard',
      qrData: 'passmate:demo-pass-late-returned',
      createdAt: days(-10),
    },
    {
      id: 'demo-pass-rejected',
      studentId: 'demo-student-3',
      studentName: 'Priya Nair',
      usn: '1DS22CS044',
      room: 'B-112',
      reason: 'personal',
      reasonDetail: 'Late night movie plan',
      destination: 'PVR Cinemas',
      outTime: days(-1),
      expectedReturn: hours(-20),
      status: 'rejected',
      parentApproved: true,
      parentApprovedAt: days(-1),
      wardenApproved: false,
      wardenApprovedAt: days(-1),
      wardenId: 'demo-warden',
      wardenNote: 'Not allowed on a weekday night.',
      createdAt: days(-1),
    },
    {
      id: 'demo-pass-parent-rejected',
      studentId: 'demo-student-2',
      studentName: 'Aarav Sharma',
      usn: '1DS22CS043',
      room: 'A-206',
      reason: 'personal',
      reasonDetail: 'Trip to Goa with friends',
      destination: 'Goa',
      outTime: days(2),
      expectedReturn: days(5),
      status: 'parent_rejected',
      parentApproved: false,
      parentApprovedAt: hours(-6),
      parentNote: 'Family function at home — please stay on campus.',
      wardenApproved: null,
      createdAt: days(-1),
    },
  ];

  for (const p of passes) {
    const { id, ...data } = p;
    batch.set(adminDb.collection('passes').doc(id), { ...passBase, ...data });
  }

  // Static parent approval tokens for the seeded passes so the demo parent
  // portal can open the real magic-link approval flow.
  batch.set(adminDb.collection('pass_secrets').doc('demo-pass-pending'), {
    passId: 'demo-pass-pending',
    parentToken: 'demo-parent-token',
    parentTokenUsed: false,
    studentId: 'demo-student',
    createdAt: now,
    rotatedAt: now,
  });
  batch.set(adminDb.collection('pass_secrets').doc('demo-pass-parent-approved'), {
    passId: 'demo-pass-parent-approved',
    parentToken: 'demo-parent-token',
    parentTokenUsed: true,
    usedAt: hours(-1),
    studentId: 'demo-student',
    createdAt: hours(-2),
    rotatedAt: hours(-2),
  });
  batch.set(adminDb.collection('pass_secrets').doc('demo-pass-parent-rejected'), {
    passId: 'demo-pass-parent-rejected',
    parentToken: 'demo-parent-token',
    parentTokenUsed: true,
    usedAt: hours(-6),
    studentId: 'demo-student-2',
    createdAt: days(-1),
    rotatedAt: days(-1),
  });

  // Top-level shape matches writeAuditLog() in passService.ts so the Admin
  // Logs page renders actor names, pass ids and hostels.
  const logs = [
    { id: 'demo-log-1', action: 'pass_created', passId: 'demo-pass-pending', actorId: 'demo-student', actorName: 'Harsh Verma', actorRole: 'student', hostelId: HOSTEL, studentName: 'Harsh Verma', reason: 'home_visit', timestamp: hours(-0.5) },
    { id: 'demo-log-2', action: 'parent_approved', passId: 'demo-pass-parent-approved', actorId: 'demo-parent', actorName: 'Ramesh Verma (Parent)', actorRole: 'parent', hostelId: HOSTEL, studentName: 'Harsh Verma', timestamp: hours(-1) },
    { id: 'demo-log-3', action: 'warden_approved', passId: 'demo-pass-approved', actorId: 'demo-warden', actorName: 'Dr. Ramesh Kumar', actorRole: 'warden', hostelId: HOSTEL, studentName: 'Aarav Sharma', note: 'Approved. Return before hostel curfew.', qrData: 'passmate:demo-pass-approved', timestamp: hours(-3) },
    { id: 'demo-log-4', action: 'exit_marked', passId: 'demo-pass-active', actorId: 'demo-guard', actorName: 'Suresh Babu', actorRole: 'guard', hostelId: HOSTEL, studentName: 'Priya Nair', timestamp: hours(-2) },
    { id: 'demo-log-5', action: 'entry_marked', passId: 'demo-pass-returned', actorId: 'demo-guard', actorName: 'Suresh Babu', actorRole: 'guard', hostelId: HOSTEL, studentName: 'Harsh Verma', isLate: false, timestamp: days(-3) },
    { id: 'demo-log-6', action: 'warden_rejected', passId: 'demo-pass-rejected', actorId: 'demo-warden', actorName: 'Dr. Ramesh Kumar', actorRole: 'warden', hostelId: HOSTEL, studentName: 'Priya Nair', note: 'Not allowed on a weekday night.', timestamp: days(-1) },
    { id: 'demo-log-7', action: 'parent_rejected', passId: 'demo-pass-parent-rejected', actorId: 'demo-parent', actorName: 'Ramesh Verma (Parent)', actorRole: 'parent', hostelId: HOSTEL, studentName: 'Aarav Sharma', note: 'Family function at home - please stay on campus.', timestamp: hours(-6) },
    { id: 'demo-log-8', action: 'settings_updated', passId: 'settings/general', actorId: 'demo-admin', actorName: 'System Admin', actorRole: 'admin', hostelId: HOSTEL, timestamp: hours(-12) },
  ];
  for (const l of logs) {
    const { id, ...data } = l;
    batch.set(adminDb.collection('audit_logs').doc(id), data);
  }

  // One pending admin invite so the Admin → Invites tab is not empty.
  batch.set(adminDb.collection('invites').doc(SEED_INVITE_PHONE), {
    phone: SEED_INVITE_PHONE,
    role: 'student',
    name: 'Neha Gupta',
    usn: '1DS22CS045',
    room: 'B-114',
    hostel: HOSTEL,
    createdBy: 'demo-admin',
    createdAt: hours(-5),
  });

  batch.set(adminDb.collection('settings').doc('general'), {
    maxPassDurationHours: 24,
    maxPassesPerMonth: 4,
    curfewTime: '21:00',
    gateOpenTime: '05:30',
    parentApprovalTimeoutHours: 12,
    qrBufferMinutes: 30,
    strictMode: true,
    lateReturnThreshold: 3,
    updatedAt: now,
    updatedBy: 'demo-admin',
  });

  batch.set(markerRef, { version: SEED_VERSION, seededAt: now });
  await batch.commit();
  return true;
}

/**
 * Delete everything that is not part of the canonical demo dataset:
 *  - every pass that is not one of the 9 seeded passes (session-created or
 *    legacy non-demo passes) and its parent token in pass_secrets
 *  - every user document that is not one of the demo role accounts
 *  - every audit log that is not one of the 8 seeded logs
 *  - every invite that is not the seeded demo invite
 * Seeded documents are left for ensureDemoSeed() to restore afterwards.
 *
 * The whole app is demo-first: "Reset demo data" is meant to return the
 * Firestore database to exactly the seeded demo content.
 */
async function cleanupDemoExtras(adminDb) {
  const seedIds = new Set(SEED_PASS_IDS);
  const demoUserIds = new Set([
    ...Object.values(DEMO_ROLES).map((spec) => spec.uid),
    ...EXTRA_STUDENTS.map((s) => s.uid),
  ]);

  // Passes + parent tokens
  const passSnap = await adminDb.collection('passes').get();
  const extraPasses = passSnap.docs.filter((d) => !seedIds.has(d.id));
  if (extraPasses.length > 0) {
    const batch = adminDb.batch();
    for (const d of extraPasses) {
      batch.delete(d.ref);
      batch.delete(adminDb.collection('pass_secrets').doc(d.id));
    }
    await batch.commit();
  }
  // Orphaned secrets (e.g. a token whose pass was already deleted)
  const secretSnap = await adminDb.collection('pass_secrets').get();
  const orphanSecrets = secretSnap.docs.filter((d) => !seedIds.has(d.id));
  if (orphanSecrets.length > 0) {
    const batch = adminDb.batch();
    for (const d of orphanSecrets) batch.delete(d.ref);
    await batch.commit();
  }

  // Users (Firestore profile docs only; Firebase Auth users are left alone)
  const userSnap = await adminDb.collection('users').get();
  const extraUsers = userSnap.docs.filter((d) => !demoUserIds.has(d.id));
  if (extraUsers.length > 0) {
    const batch = adminDb.batch();
    for (const d of extraUsers) batch.delete(d.ref);
    await batch.commit();
  }

  // Audit logs
  const seedLogIds = new Set(SEED_LOG_IDS);
  const logSnap = await adminDb.collection('audit_logs').get();
  const extraLogs = logSnap.docs.filter((d) => !seedLogIds.has(d.id));
  if (extraLogs.length > 0) {
    const batch = adminDb.batch();
    for (const d of extraLogs) batch.delete(d.ref);
    await batch.commit();
  }

  // Invites
  const invSnap = await adminDb.collection('invites').get();
  const extraInvites = invSnap.docs.filter((d) => d.id !== SEED_INVITE_PHONE);
  if (extraInvites.length > 0) {
    const batch = adminDb.batch();
    for (const d of extraInvites) batch.delete(d.ref);
    await batch.commit();
  }
}

// POST /api/demo/login — one-click demo login. Returns a Firebase custom token.
// Also restores the canonical demo seed documents so every login starts fresh
// (passes created during earlier demo sessions are kept).
router.post('/login', demoDisabled, async (req, res) => {
  try {
    const role = String(req.body?.role || '').toLowerCase();
    const spec = DEMO_ROLES[role];
    if (!spec) {
      return res.status(400).json({ error: 'Unknown demo role. Use student, parent, warden, guard or admin.' });
    }
    if (!hasFirebaseCredentials()) {
      return res.status(503).json({ error: 'Firebase Admin credentials are not configured on the server.' });
    }

    const adminDb = getAdminDb();
    const adminAuth = getAdminAuth();

    await ensureDemoSeed(adminDb);
    await ensureDemoUserDoc(adminDb, role);

    // Make sure the Firebase Auth user exists for this deterministic UID.
    try {
      await adminAuth.getUser(spec.uid);
    } catch (err) {
      if (err?.code === 'auth/user-not-found') {
        await adminAuth.createUser({
          uid: spec.uid,
          displayName: spec.profile.name,
        });
      } else {
        throw err;
      }
    }

    const claims = { demo: true, demoRole: role };
    await adminAuth.setCustomUserClaims(spec.uid, claims);
    const customToken = await adminAuth.createCustomToken(spec.uid, claims);

    return res.json({
      success: true,
      role,
      uid: spec.uid,
      name: spec.profile.name,
      customToken,
    });
  } catch (err) {
    console.error('[demo-login] error:', err);
    return res.status(500).json({ error: err?.message || 'Unable to start demo session.' });
  }
});

// GET /api/demo/parent-requests — demo parent portal data.
// Lists the demo student's passes and hands back a magic-link path for any pass
// still awaiting the parent's decision.
router.get('/parent-requests', demoDisabled, async (_req, res) => {
  try {
    if (!hasFirebaseCredentials()) {
      return res.status(503).json({ error: 'Firebase Admin credentials are not configured on the server.' });
    }

    const adminDb = getAdminDb();
    const snap = await adminDb.collection('passes').where('studentId', '==', DEMO_STUDENT_UID).get();

    const items = [];
    for (const d of snap.docs) {
      const p = d.data() || {};
      const awaitingParent = p.status === 'pending' && (p.parentApproved === null || p.parentApproved === undefined);
      let approvalPath = null;
      if (awaitingParent) {
        const token = await ensureParentToken(adminDb, d.id, DEMO_STUDENT_UID);
        approvalPath = `/parent/approve/${d.id}?token=${encodeURIComponent(token)}`;
      }
      items.push({
        id: d.id,
        studentName: p.studentName || '',
        usn: p.usn || '',
        room: p.room || '',
        reason: p.reason || '',
        reasonDetail: p.reasonDetail || '',
        destination: p.destination || '',
        outTime: iso(p.outTime),
        expectedReturn: iso(p.expectedReturn),
        status: p.status || 'pending',
        parentApproved: p.parentApproved ?? null,
        parentNote: p.parentNote ?? null,
        awaitingParent,
        approvalPath,
        createdAt: iso(p.createdAt),
      });
    }

    items.sort((a, b) => {
      if (a.awaitingParent !== b.awaitingParent) return a.awaitingParent ? -1 : 1;
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });

    return res.json({ success: true, requests: items });
  } catch (err) {
    console.error('[demo] parent-requests error:', err);
    return res.status(500).json({ error: err?.message || 'Unable to load demo parent requests.' });
  }
});

// POST /api/demo/reset — restore all demo documents to their initial state.
router.post('/reset', demoDisabled, async (_req, res) => {
  try {
    if (!hasFirebaseCredentials()) {
      return res.status(503).json({ error: 'Firebase Admin credentials are not configured on the server.' });
    }

    const adminDb = getAdminDb();
    await cleanupDemoExtras(adminDb);
    await ensureDemoSeed(adminDb);
    for (const role of Object.keys(DEMO_ROLES)) {
      await ensureDemoUserDoc(adminDb, role, { overwrite: true });
    }

    return res.json({ success: true, message: 'Demo data reset to the initial state.' });
  } catch (err) {
    console.error('[demo] reset error:', err);
    return res.status(500).json({ error: err?.message || 'Unable to reset demo data.' });
  }
});

export default router;
