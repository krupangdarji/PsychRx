/**
 * PsychRx Firestore Security Rules Specification Test Matrix
 * Verifies the "Dirty Dozen" adversarial payloads against firestore.rules.
 * Run against Firebase Emulator Suite with @firebase/rules-unit-testing when emulators are active.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  actor: 'public' | 'clinician' | 'unverified_admin_email' | 'admin';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED' | 'ALLOW';
}

export const DIRTY_DOZEN_SECURITY_TESTS: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unpublished Draft Leak (GET)',
    actor: 'public',
    operation: 'get',
    path: '/drugs/draft-agent',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Blanket Unfiltered Drug Collection Scrape (LIST)',
    actor: 'clinician',
    operation: 'list',
    path: '/drugs',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified Email Spoofing Attack on Admin Gate',
    actor: 'unverified_admin_email',
    operation: 'create',
    path: '/drugs/spoofed-agent',
    payload: { id: 'spoofed-agent', status: 'published' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Privilege Self-Escalation via User Profile Ghost Field',
    actor: 'clinician',
    operation: 'create',
    path: '/users/clinician-1',
    payload: { uid: 'clinician-1', role: 'admin', isAdmin: true, favourites: [], recentlyViewed: [] },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Non-Admin Self-Insertion into /admins Collection',
    actor: 'clinician',
    operation: 'create',
    path: '/admins/clinician-1',
    payload: { uid: 'clinician-1', reviewerName: 'Attacker', grantedByUid: 'clinician-1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Cross-User PII & Preferences Snooping',
    actor: 'clinician',
    operation: 'get',
    path: '/users/other-clinician-uid',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Clinical Revision Audit Log Tampering (DELETE)',
    actor: 'admin',
    operation: 'delete',
    path: '/revisions/rev_001',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Shadow Ghost Key Injection on Drug Monograph',
    actor: 'admin',
    operation: 'create',
    path: '/drugs/valid-id',
    payload: { id: 'valid-id', bypassVerification: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Invalid Path Variable / ID Poisoning',
    actor: 'admin',
    operation: 'create',
    path: '/drugs/invalid$id!with*badchars',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Array Overflow & Type Poisoning in User Favourites',
    actor: 'clinician',
    operation: 'update',
    path: '/users/clinician-1',
    payload: { favourites: [12345] },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Backdated Client Timestamp Forgery',
    actor: 'clinician',
    operation: 'create',
    path: '/users/clinician-1',
    payload: { uid: 'clinician-1', favourites: [], recentlyViewed: [], createdAt: '1999-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Immutable createdAt Field Mutation on Update',
    actor: 'clinician',
    operation: 'update',
    path: '/users/clinician-1',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
];
