import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getDocsFromServer,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import {
  ADMIN_BOOTSTRAP_EMAIL,
  ADMIN_OWNER_UID,
  auth,
  db,
  handleFirestoreError,
  OperationType,
} from '@/src/lib/firebase';
import { toSlug } from '@/src/lib/validation';
import type {
  ClinicalEntry,
  ClinicalRevision,
  ContentStatus,
  DrugMonograph,
  PermittedTextbookRecord,
  UserPreferences,
} from '@/src/types/clinical';

function isPlainObject(val: unknown): val is Record<string, unknown> {
  if (typeof val !== 'object' || val === null) return false;
  const proto = Object.getPrototypeOf(val);
  return proto === Object.prototype || proto === null;
}

/**
 * Recursively strips `undefined` properties from plain objects and arrays while
 * preserving Firestore FieldValue sentinels (e.g., serverTimestamp()) and Timestamp instances.
 */
export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (isPlainObject(value)) {
    const cleaned: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value)) {
      if (val !== undefined) {
        cleaned[key] = stripUndefinedDeep(val);
      }
    }
    return cleaned as T;
  }
  return value;
}

function normalizeTimestamp(val: unknown): string | undefined {
  if (!val) return undefined;
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'toDate' in val) {
    return (val as Timestamp).toDate().toISOString();
  }
  return undefined;
}

function hydrateDoc<T extends { createdAt?: string; updatedAt?: string }>(raw: Record<string, unknown>): T {
  return {
    ...raw,
    createdAt: normalizeTimestamp(raw.createdAt),
    updatedAt: normalizeTimestamp(raw.updatedAt),
  } as T;
}

export function isOfflineOrUnavailableError(error: unknown): boolean {
  if (!error) return false;
  const code = (error as { code?: string })?.code;
  if (code === 'unavailable') return true;
  const message = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    message.includes('the client is offline') ||
    message.includes('could not reach cloud firestore') ||
    message.includes('failed to get document because the client is offline')
  );
}

export async function listPublishedDrugs(): Promise<DrugMonograph[]> {
  const path = 'drugs';
  try {
    const q = query(collection(db, path), where('status', '==', 'published'), limit(500));
    let snap = await getDocs(q);
    if (snap.empty && snap.metadata.fromCache) {
      snap = await getDocsFromServer(q);
    }
    return snap.docs
      .map((d) => hydrateDoc<DrugMonograph>(d.data()))
      .sort((a, b) => a.genericName.localeCompare(b.genericName));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listAllDrugsAdmin(): Promise<DrugMonograph[]> {
  const path = 'drugs';
  try {
    const q = query(collection(db, path), limit(1000));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => hydrateDoc<DrugMonograph>(d.data()))
      .sort((a, b) => a.genericName.localeCompare(b.genericName));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listPublishedEntries(): Promise<ClinicalEntry[]> {
  const path = 'clinical_entries';
  try {
    const q = query(collection(db, path), where('status', '==', 'published'), limit(1000));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => hydrateDoc<ClinicalEntry>(d.data()))
      .sort((a, b) => a.title.localeCompare(b.title));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listAllEntriesAdmin(): Promise<ClinicalEntry[]> {
  const path = 'clinical_entries';
  try {
    const q = query(collection(db, path), limit(1000));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => hydrateDoc<ClinicalEntry>(d.data()))
      .sort((a, b) => a.title.localeCompare(b.title));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listPublishedTextbooks(): Promise<PermittedTextbookRecord[]> {
  const path = 'textbooks';
  try {
    const q = query(collection(db, path), where('status', '==', 'published'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => hydrateDoc<PermittedTextbookRecord>(d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listAllTextbooksAdmin(): Promise<PermittedTextbookRecord[]> {
  const path = 'textbooks';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => hydrateDoc<PermittedTextbookRecord>(d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function writeRevisionRecord(params: {
  entityType: 'drug' | 'clinical_entry' | 'textbook';
  entityId: string;
  entityTitle: string;
  version: number;
  action: 'created' | 'updated' | 'status_changed' | 'imported' | 'deleted';
  previousStatus?: string;
  newStatus?: string;
  reviewerName: string;
  changeSummary: string;
  snapshot: Record<string, unknown>;
}) {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const revId = `rev_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `revisions/${revId}`;
  try {
    const revPayload = stripUndefinedDeep({
      id: revId,
      entityType: params.entityType,
      entityId: params.entityId,
      entityTitle: params.entityTitle.slice(0, 240),
      version: params.version,
      action: params.action,
      previousStatus: (params.previousStatus || '').slice(0, 40),
      newStatus: (params.newStatus || '').slice(0, 40),
      reviewerName: (params.reviewerName || auth.currentUser?.displayName || 'Admin').slice(0, 160),
      reviewerUid: uid,
      changeSummary: params.changeSummary.slice(0, 1000),
      snapshot: params.snapshot,
      createdAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'revisions', revId), revPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveDrugMonograph(
  monograph: Omit<DrugMonograph, 'updatedByUid' | 'createdAt' | 'updatedAt'>,
  options: {
    isNew?: boolean;
    action?: 'created' | 'updated' | 'status_changed' | 'imported';
    previousStatus?: ContentStatus;
    changeSummary?: string;
  } = {}
): Promise<DrugMonograph> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required for clinical editing.');

  const slug = monograph.slug || toSlug(monograph.genericName) || `drug-${Date.now()}`;
  const id = monograph.id || slug;
  const ref = doc(db, 'drugs', id);
  const path = `drugs/${id}`;

  let currentOp: OperationType = OperationType.GET;
  let exists = false;
  let existingData: Record<string, unknown> | null = null;
  let nextVersion = monograph.version || 1;
  const syncedStatus: ContentStatus = monograph.status || monograph.verificationStatus || 'draft';

  try {
    const existingSnap = await getDoc(ref);
    exists = existingSnap.exists();
    existingData = exists ? (existingSnap.data() as Record<string, unknown>) : null;
    nextVersion = exists ? Number(existingData?.version || 1) + 1 : monograph.version || 1;

    currentOp = exists ? OperationType.UPDATE : OperationType.CREATE;

    const payload = stripUndefinedDeep<Record<string, unknown>>({
      ...monograph,
      id,
      slug,
      status: syncedStatus,
      verificationStatus: syncedStatus,
      version: nextVersion,
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
      createdAt: exists && existingData?.createdAt ? existingData.createdAt : serverTimestamp(),
    });

    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, currentOp, path);
  }

  await writeRevisionRecord({
    entityType: 'drug',
    entityId: id,
    entityTitle: monograph.genericName,
    version: nextVersion,
    action: options.action || (exists ? 'updated' : 'created'),
    previousStatus: options.previousStatus || (existingData?.status as string | undefined),
    newStatus: syncedStatus,
    reviewerName: monograph.reviewerName || auth.currentUser?.displayName || 'Clinical Reviewer',
    changeSummary:
      options.changeSummary ||
      (exists ? `Updated monograph to v${nextVersion}` : 'Created new drug monograph'),
    snapshot: {
      genericName: monograph.genericName,
      drugClass: monograph.drugClass,
      status: syncedStatus,
      reviewerName: monograph.reviewerName,
      lastReviewedDate: monograph.lastReviewedDate,
      referenceCount: monograph.references?.length || 0,
    },
  });

  return {
    ...monograph,
    id,
    slug,
    status: syncedStatus,
    verificationStatus: syncedStatus,
    version: nextVersion,
    updatedByUid: uid,
    updatedAt: new Date().toISOString(),
  };
}

export async function deleteDrugMonograph(drug: DrugMonograph): Promise<void> {
  const path = `drugs/${drug.id}`;
  try {
    await deleteDoc(doc(db, 'drugs', drug.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }

  await writeRevisionRecord({
    entityType: 'drug',
    entityId: drug.id,
    entityTitle: drug.genericName,
    version: drug.version + 1,
    action: 'deleted',
    previousStatus: drug.status,
    newStatus: 'deleted',
    reviewerName: drug.reviewerName || auth.currentUser?.displayName || 'Clinical Reviewer',
    changeSummary: `Deleted drug monograph "${drug.genericName}"`,
    snapshot: { id: drug.id, genericName: drug.genericName, drugClass: drug.drugClass },
  });
}

export async function saveClinicalEntry(
  entry: Omit<ClinicalEntry, 'updatedByUid' | 'createdAt' | 'updatedAt'>,
  options: {
    action?: 'created' | 'updated' | 'status_changed' | 'imported';
    previousStatus?: ContentStatus;
    changeSummary?: string;
  } = {}
): Promise<ClinicalEntry> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required for clinical editing.');

  const id = entry.id || `${entry.moduleType}-${toSlug(entry.title) || Date.now()}`;
  const ref = doc(db, 'clinical_entries', id);
  const path = `clinical_entries/${id}`;

  let currentOp: OperationType = OperationType.GET;
  let exists = false;
  let existingData: Record<string, unknown> | null = null;
  let nextVersion = entry.version || 1;

  try {
    const existingSnap = await getDoc(ref);
    exists = existingSnap.exists();
    existingData = exists ? (existingSnap.data() as Record<string, unknown>) : null;
    nextVersion = exists ? Number(existingData?.version || 1) + 1 : entry.version || 1;

    currentOp = exists ? OperationType.UPDATE : OperationType.CREATE;

    const payload = stripUndefinedDeep<Record<string, unknown>>({
      ...entry,
      id,
      version: nextVersion,
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
      createdAt: exists && existingData?.createdAt ? existingData.createdAt : serverTimestamp(),
    });

    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, currentOp, path);
  }

  await writeRevisionRecord({
    entityType: 'clinical_entry',
    entityId: id,
    entityTitle: entry.title,
    version: nextVersion,
    action: options.action || (exists ? 'updated' : 'created'),
    previousStatus: options.previousStatus || (existingData?.status as string | undefined),
    newStatus: entry.status,
    reviewerName: entry.reviewerName || auth.currentUser?.displayName || 'Clinical Reviewer',
    changeSummary:
      options.changeSummary ||
      `${exists ? 'Updated' : 'Created'} ${entry.moduleType} record "${entry.title}"`,
    snapshot: {
      moduleType: entry.moduleType,
      title: entry.title,
      status: entry.status,
      severity: entry.severity,
    },
  });

  return {
    ...entry,
    id,
    version: nextVersion,
    updatedByUid: uid,
    updatedAt: new Date().toISOString(),
  };
}

export async function deleteClinicalEntry(entry: ClinicalEntry): Promise<void> {
  const path = `clinical_entries/${entry.id}`;
  try {
    await deleteDoc(doc(db, 'clinical_entries', entry.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }

  await writeRevisionRecord({
    entityType: 'clinical_entry',
    entityId: entry.id,
    entityTitle: entry.title,
    version: entry.version + 1,
    action: 'deleted',
    previousStatus: entry.status,
    newStatus: 'deleted',
    reviewerName: entry.reviewerName || auth.currentUser?.displayName || 'Clinical Reviewer',
    changeSummary: `Deleted ${entry.moduleType} entry "${entry.title}"`,
    snapshot: { id: entry.id, moduleType: entry.moduleType, title: entry.title },
  });
}

export async function saveTextbookRecord(
  book: PermittedTextbookRecord,
  changeSummary?: string
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required.');
  const path = `textbooks/${book.id}`;

  let currentOp: OperationType = OperationType.GET;
  let exists = false;

  try {
    const ref = doc(db, 'textbooks', book.id);
    const existing = await getDoc(ref);
    exists = existing.exists();
    const existingData = exists ? (existing.data() as Record<string, unknown>) : null;
    currentOp = exists ? OperationType.UPDATE : OperationType.CREATE;

    const payload = stripUndefinedDeep<Record<string, unknown>>({
      ...book,
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
      createdAt: exists && existingData?.createdAt ? existingData.createdAt : serverTimestamp(),
    });

    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, currentOp, path);
  }

  await writeRevisionRecord({
    entityType: 'textbook',
    entityId: book.id,
    entityTitle: book.title,
    version: 1,
    action: exists ? 'updated' : 'created',
    newStatus: book.status,
    reviewerName: auth.currentUser?.displayName || 'Clinical Reviewer',
    changeSummary: changeSummary || `Updated textbook metadata for ${book.title}`,
    snapshot: {
      title: book.title,
      edition: book.edition,
      publicationYear: book.publicationYear,
      authorsOrEditors: book.authorsOrEditors,
    },
  });
}

export async function listRevisionsAdmin(): Promise<ClinicalRevision[]> {
  const path = 'revisions';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(500));
    const snap = await getDocs(q);
    return snap.docs.map((d) => hydrateDoc<ClinicalRevision>(d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function checkIsUserAdmin(
  uid: string,
  email?: string | null,
  emailVerified?: boolean
): Promise<boolean> {
  if (
    emailVerified === true &&
    (uid === ADMIN_OWNER_UID || email?.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL)
  ) {
    return true;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function getUserPreferences(uid: string): Promise<UserPreferences | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return hydrateDoc<UserPreferences>(snap.data());
  } catch (error) {
    if (isOfflineOrUnavailableError(error)) {
      return null;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserPreferences(
  uid: string,
  favourites: string[],
  recentlyViewed: string[],
  displayName?: string
): Promise<void> {
  const path = `users/${uid}`;
  let currentOp: OperationType = OperationType.GET;
  try {
    const ref = doc(db, 'users', uid);
    const existing = await getDoc(ref);
    const exists = existing.exists();
    const existingData = exists ? (existing.data() as Record<string, unknown>) : null;
    currentOp = exists ? OperationType.UPDATE : OperationType.CREATE;

    await setDoc(
      ref,
      stripUndefinedDeep({
        uid,
        displayName: (displayName || '').slice(0, 120),
        favourites: favourites.slice(0, 100),
        recentlyViewed: recentlyViewed.slice(0, 30),
        updatedAt: serverTimestamp(),
        createdAt: exists && existingData?.createdAt ? existingData.createdAt : serverTimestamp(),
      })
    );
  } catch (error) {
    if (isOfflineOrUnavailableError(error)) {
      return;
    }
    handleFirestoreError(error, currentOp, path);
  }
}
