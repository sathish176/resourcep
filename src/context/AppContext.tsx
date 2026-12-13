import React, { createContext, useContext, useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  mapFirebaseAuthError,
  OperationType,
  persistenceReadyPromise,
} from '../lib/firebase';
import {
  DEPARTMENTS,
  CATEGORIES as INITIAL_CATEGORIES,
  isPsgCollegeEmail,
  isCreatorEmail,
  isMainCreatorEmail,
  COLLEGE_INFO,
  MAIN_CREATOR,
} from '../data/mockData';
import type {
  StudentUser,
  ResourceItem,
  ResourceRequest,
  CommunityPost,
  CampusTransaction,
  DirectMessage,
  AppNotification,
  CrossDeptMatch,
  NegotiationOffer,
  PaymentMethod,
  PaymentOrder,
  MediationCase,
  PublicMetrics,
  LeaderboardEntry,
  DepartmentCode,
  AcademicYear,
  ResourceAction,
  ResourceCondition,
  ResourceStatus,
  BorrowLifecycleStatus,
  AiReturnCheckResult,
  PaymentCheckoutRequest,
  ActivityActionType,
} from '../types';

const PREFS_STORAGE_KEY = 'resource_psgitech_ui_prefs_v1';
const LEGACY_AUTH_TOKEN_STORAGE_KEY = 'resource_auth_token_v1';
const DEFAULT_ANNOUNCEMENT =
  'Exclusively for PSG Institute of Technology and Applied Research (@psgitech.ac.in) · Announcement: Online Payment is Coming Soon! · Cash on Campus Handover & Mutual Deal · Direct Phone & WhatsApp Contact.';
const DEFAULT_RESOURCE_IMG = '/src/assets/images/calc_instrument_1795877073209.jpg';

function clearLegacyWebStorageTokens() {
  try {
    localStorage.removeItem(LEGACY_AUTH_TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage cleanup errors
  }
  try {
    sessionStorage.removeItem(LEGACY_AUTH_TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage cleanup errors
  }
}

function nowStamp(): string {
  return new Date().toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out as T;
}

function getDeviceLabel(): string {
  try {
    if (typeof navigator === 'undefined') return 'Web Browser';
    return navigator.userAgent.slice(0, 110);
  } catch {
    return 'Web Browser';
  }
}

function sanitizeImagesForFirestore(images?: string[]): string[] {
  if (!Array.isArray(images)) return [DEFAULT_RESOURCE_IMG];
  const valid = images
    .filter((img): img is string => typeof img === 'string' && img.trim().length > 0 && img.length <= 350000)
    .slice(0, 6);
  return valid.length > 0 ? valid : [DEFAULT_RESOURCE_IMG];
}

function sanitizeVideosForFirestore(videos?: string[]): string[] {
  if (!Array.isArray(videos)) return [];
  return videos
    .filter(
      (v): v is string =>
        typeof v === 'string' &&
        v.trim().length > 0 &&
        !v.trim().startsWith('data:') &&
        v.trim().length <= 2048
    )
    .slice(0, 3);
}

interface AddResourceInput {
  id?: string;
  name: string;
  description: string;
  category: string;
  images?: string[];
  videos?: string[];
  originalPrice: number;
  price: number;
  negotiable?: boolean;
  rentPeriodUnit?: 'week' | 'month';
  rentMaxDuration?: string;
  damageFineAmount?: number;
  damageFinePolicy?: string;
  sellerPhone?: string;
  sellerWhatsapp?: string;
  condition: ResourceCondition;
  department: DepartmentCode;
  academicYear: AcademicYear;
  semester: string;
  quantity: number;
  action: ResourceAction;
  borrowDuration?: string;
  borrowConditions?: string;
  availabilityWindow?: string;
  deposit?: number;
  exchangeFor?: string;
}

interface RegisterInput {
  name: string;
  email: string;
  regNo: string;
  password: string;
  phone: string;
  whatsapp: string;
  department: DepartmentCode;
  academicYear: AcademicYear;
  semester: string;
}

export interface CreatePaymentOrderPayload {
  actionType: 'Purchase' | 'Rent' | 'Fine';
  resourceId: string;
  paymentMethod: PaymentMethod;
  negotiationId?: string;
  fineTxId?: string;
  rentalDays?: number;
  rentWeeks?: number;
  rentReturnDate?: string;
  rentMutualNote?: string;
  buyerPhone?: string;
  buyerWhatsapp?: string;
}

export interface CreatePaymentOrderResult {
  ok: boolean;
  reused?: boolean;
  error?: string;
  order?: PaymentOrder;
}

interface AppContextValue {
  user: StudentUser | null;
  sessionChecked: boolean;
  emailVerified: boolean;
  resendVerificationEmail: () => Promise<boolean>;
  reloadAuthUser: () => Promise<boolean>;
  setUser: React.Dispatch<React.SetStateAction<StudentUser | null>>;
  apiFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  refreshState: () => Promise<void>;
  isCreator: boolean;
  isMainCreator: boolean;
  publicMetrics: PublicMetrics;
  leaderboard: LeaderboardEntry[];
  resources: ResourceItem[];
  requests: ResourceRequest[];
  posts: CommunityPost[];
  categories: string[];
  wishlist: string[];
  recentlyViewed: string[];
  transactions: CampusTransaction[];
  negotiations: NegotiationOffer[];
  paymentOrders: PaymentOrder[];
  mediationCases: MediationCase[];
  messages: DirectMessage[];
  notifications: AppNotification[];
  blockedUsers: string[];
  announcement: string;
  updateAnnouncement: (text: string) => Promise<void>;
  crossDepartmentMatches: CrossDeptMatch[];
  departmentStats: Array<{
    code: DepartmentCode;
    name: string;
    shortDesc: string;
    accent: string;
    suggestions: string[];
    announcement: string;
    count: number;
    donatedCount: number;
  }>;
  recommendedForMyDept: ResourceItem[];
  recommendedAcrossCampus: ResourceItem[];
  toast: { msg: string; type: 'success' | 'error'; id: number } | null;
  showToast: (msg: string, type?: 'success' | 'error') => void;
  authModalOpen: boolean;
  setAuthModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  toggleWishlist: (id: string) => void;
  trackView: (id: string) => void;
  recordSearchLog: (queryText: string, department?: string, category?: string) => void;
  addOrUpdateResource: (form: AddResourceInput) => Promise<boolean>;
  updateResourceStatus: (id: string, status: ResourceStatus) => Promise<void>;
  deleteResource: (id: string) => Promise<void>;
  createTransaction: (
    resource: ResourceItem,
    type: 'Donate' | 'Borrow' | 'Exchange',
    extra?: {
      note?: string;
      counterOffer?: string;
      returnDate?: string;
      buyerPhone?: string;
      buyerWhatsapp?: string;
    }
  ) => Promise<boolean>;
  updateTransactionStatus: (txId: string, status: string, borrowStatus?: BorrowLifecycleStatus) => Promise<void>;
  updateTransactionReturnCheck: (
    txId: string,
    updates: {
      handoverPhoto?: string;
      returnPhoto?: string;
      aiReturnCheck?: AiReturnCheckResult;
    }
  ) => Promise<void>;
  chargeDamageFine: (txId: string, fineAmount: number, damageNote: string) => Promise<boolean>;
  confirmHandover: (txId: string) => Promise<boolean>;
  rejectHandover: (txId: string) => Promise<boolean>;
  confirmReturn: (txId: string) => Promise<boolean>;
  createPaymentOrder: (payload: CreatePaymentOrderPayload) => Promise<CreatePaymentOrderResult>;
  cancelPaymentOrder: (orderId: string) => Promise<void>;
  quickCheckoutRequest: PaymentCheckoutRequest | null;
  openQuickCheckout: (
    item: ResourceItem,
    options?: {
      negotiationId?: string;
      amountInr?: number;
      rentalDays?: number;
      rentWeeks?: number;
      rentReturnDate?: string;
      rentMutualNote?: string;
      paymentMethod?: PaymentMethod;
      buyerPhone?: string;
      buyerWhatsapp?: string;
    }
  ) => void;
  closeQuickCheckout: () => void;
  submitNegotiation: (
    resource: ResourceItem,
    offeredPrice: number,
    message: string,
    buyerPhone?: string,
    buyerWhatsapp?: string
  ) => Promise<boolean>;
  respondNegotiation: (
    negId: string,
    status: NegotiationOffer['status'],
    counterPrice?: number,
    message?: string
  ) => Promise<boolean>;
  initiateMediation: (transactionId: string) => Promise<MediationCase | null>;
  sendMediationMessage: (caseId: string, text: string, suggestedFineAmount?: number) => Promise<boolean>;
  acceptMediationFine: (caseId: string, amount?: number) => Promise<boolean>;
  addReview: (resourceId: string, rating: number, text: string) => Promise<void>;
  addRequest: (reqForm: Omit<ResourceRequest, 'id' | 'requesterName' | 'createdAt' | 'responses'>) => Promise<void>;
  respondToRequest: (reqId: string) => Promise<void>;
  addPost: (postForm: { title: string; body: string; channel: string; type: string }) => Promise<void>;
  likePost: (postId: string) => Promise<void>;
  addComment: (postId: string, text: string) => Promise<void>;
  sendMessage: (withName: string, text: string) => Promise<void>;
  blockUser: (name: string) => void;
  addReport: (target: string, reason: string) => Promise<void>;
  resolveReport: (id: string) => Promise<void>;
  addCategory: (name: string) => Promise<void>;
  deleteCategory: (name: string) => Promise<void>;
  editPost: (postId: string, updates: { title: string; body: string; channel?: string }) => Promise<boolean>;
  deletePost: (postId: string) => Promise<boolean>;
  deleteComment: (postId: string, commentId: string) => Promise<boolean>;
  toggleBanUser: (email: string, banned: boolean, banReason?: string) => Promise<boolean>;
  deleteUserAccount: (email: string) => Promise<boolean>;
  adminUpdateTransaction: (
    txId: string,
    updates: {
      status?: string;
      borrowStatus?: BorrowLifecycleStatus;
      damageFineStatus?: CampusTransaction['damageFineStatus'];
      note?: string;
    }
  ) => Promise<boolean>;
  adminUpdateMediation: (
    caseId: string,
    updates: { status?: MediationCase['status']; agreedFineAmount?: number; note?: string }
  ) => Promise<boolean>;
  updateAccountDetails: (
    targetEmail: string,
    updates: Partial<{
      name: string;
      regNo: string;
      department: DepartmentCode;
      academicYear: AcademicYear;
      semester: string;
      phone: string;
      whatsapp: string;
      greenPoints: number;
      verified: boolean;
      password: string;
      bio: string;
    }>
  ) => Promise<boolean>;
  markNotificationsRead: () => void;
  loggedInMembersCount: number;
  totalRegisteredUsers: number;
  storageStatus: 'connected' | 'not connected' | null;
  registerAccount: (form: RegisterInput) => Promise<{ ok: boolean; error?: string; alreadyExists?: boolean }>;
  loginWithPassword: (email: string, password: string) => Promise<{ ok: boolean; error?: string; notRegistered?: boolean }>;
  requestPasswordReset: (email: string) => Promise<{ ok: boolean; message?: string; error?: string }>;
  resetPasswordWithCode: (email: string, code: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  logoutUser: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export async function readJsonSafe<T = Record<string, unknown>>(res: Response): Promise<T | null> {
  const ct = String(res.headers.get('content-type') || '').toLowerCase();
  if (!ct.includes('application/json')) return null;
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const loadUiPrefs = () => {
    try {
      const raw = localStorage.getItem(PREFS_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  };
  const prefs = useMemo(() => loadUiPrefs(), []);

  const [user, setUser] = useState<StudentUser | null>(null);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [emailVerified, setEmailVerified] = useState(false);
  const [storageStatus, setStorageStatus] = useState<'connected' | 'not connected' | null>(null);

  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [requests, setRequests] = useState<ResourceRequest[]>([]);
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [categories, setCategories] = useState<string[]>(INITIAL_CATEGORIES);
  const [announcement, setAnnouncement] = useState<string>(DEFAULT_ANNOUNCEMENT);
  const [transactions, setTransactions] = useState<CampusTransaction[]>([]);
  const [negotiations, setNegotiations] = useState<NegotiationOffer[]>([]);
  const [paymentOrders, setPaymentOrders] = useState<PaymentOrder[]>([]);
  const [mediationCases, setMediationCases] = useState<MediationCase[]>([]);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [quickCheckoutRequest, setQuickCheckoutRequest] = useState<PaymentCheckoutRequest | null>(null);

  const [wishlist, setWishlist] = useState<string[]>(prefs.wishlist || []);
  const [recentlyViewed, setRecentlyViewed] = useState<string[]>(prefs.recentlyViewed || []);
  const [blockedUsers, setBlockedUsers] = useState<string[]>(prefs.blockedUsers || []);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error'; id: number } | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const registrationPendingRef = useRef<{ uid?: string; profile?: StudentUser } | null>(null);
  const visitLoggedUidRef = useRef<string | null>(null);
  const lastSearchKeyRef = useRef<{ key: string; at: number }>({ key: '', at: 0 });

  useEffect(() => {
    clearLegacyWebStorageTokens();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        PREFS_STORAGE_KEY,
        JSON.stringify({ wishlist, recentlyViewed, blockedUsers })
      );
    } catch {
      // Ignore UI pref storage error
    }
  }, [wishlist, recentlyViewed, blockedUsers]);

  const showToast = useCallback((msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const isCreator = isCreatorEmail(user?.email);
  const isMainCreator = isMainCreatorEmail(user?.email);

  const publicMetrics = useMemo<PublicMetrics>(() => {
    return {
      totalRegisteredUsers: Math.max(leaderboard.length, user ? 1 : 0),
      activeLoggedInUsers: user ? 1 : 0,
      onlineNowUsers: user ? 1 : 0,
      signedInTodayUsers: user ? 1 : 0,
      totalActiveSessions: user ? 1 : 0,
      totalListings: resources.length,
      totalOrders: transactions.length,
    };
  }, [leaderboard.length, user, resources.length, transactions.length]);

  const apiFetch = useCallback(
    async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
      const headers = new Headers(init.headers);
      if (init.body && !headers.has('Content-Type') && !(init.body instanceof FormData)) {
        headers.set('Content-Type', 'application/json');
      }
      const fbUser = auth.currentUser;
      if (fbUser) {
        try {
          const token = await fbUser.getIdToken();
          headers.set('Authorization', `Bearer ${token}`);
        } catch {
          // Proceed without bearer if token unavailable
        }
      }
      if (user?.department) headers.set('X-User-Dept', user.department);
      if (user?.name) headers.set('X-User-Name', user.name);
      return fetch(input, { ...init, headers });
    },
    [user?.department, user?.name]
  );

  // Helper to log site activity cleanly to Firestore
  const writeActivityLog = useCallback(
    async (
      action: ActivityActionType,
      detail: string,
      target?: string,
      actorOverride?: StudentUser
    ) => {
      const actor = actorOverride || user;
      const uid = auth.currentUser?.uid || actor?.id;
      if (!actor || !uid) return;
      const logId = makeId('act');
      try {
        await setDoc(
          doc(db, 'activityLogs', logId),
          stripUndefined({
            id: logId,
            actorUid: uid,
            action,
            actorEmail: actor.email.toLowerCase(),
            actorName: actor.name.slice(0, 120),
            actorDept: actor.department,
            target: target ? target.slice(0, 200) : '',
            detail: detail.slice(0, 500),
            timestamp: nowStamp(),
            createdAtMs: Date.now(),
            deviceLabel: getDeviceLabel(),
          })
        );
      } catch (err) {
        console.warn('[RE:SOURCE] Failed to record activity log:', err);
      }
    },
    [user]
  );

  const writeLoginEvent = useCallback(
    async (
      event: 'register' | 'login' | 'logout',
      account: StudentUser,
      detail?: string
    ) => {
      const uid = auth.currentUser?.uid || account.id;
      if (!uid) return;
      const eventId = makeId('ev');
      try {
        await setDoc(
          doc(db, 'loginEvents', eventId),
          stripUndefined({
            id: eventId,
            userUid: uid,
            email: account.email.toLowerCase(),
            name: account.name.slice(0, 120),
            department: account.department,
            event,
            timestamp: nowStamp(),
            createdAtMs: Date.now(),
            deviceLabel: getDeviceLabel(),
            detail: detail ? detail.slice(0, 300) : '',
          })
        );
      } catch (err) {
        console.warn('[RE:SOURCE] Failed to record login event:', err);
      }
    },
    []
  );

  const sendCampusNotification = useCallback(
    async (recipientEmail: string, text: string, recipientUid?: string) => {
      const actorUid = auth.currentUser?.uid || user?.id;
      if (!actorUid || !recipientEmail) return;
      const notifId = makeId('notif');
      try {
        await setDoc(
          doc(db, 'notifications', notifId),
          stripUndefined({
            id: notifId,
            actorId: actorUid,
            recipientUid: recipientUid || '',
            recipientEmail: recipientEmail.trim().toLowerCase(),
            text: text.slice(0, 400),
            unread: true,
            time: nowStamp(),
            createdAtMs: Date.now(),
          })
        );
      } catch (err) {
        console.warn('[RE:SOURCE] Notification delivery warning:', err);
      }
    },
    [user?.id]
  );

  const recordVisitForUser = useCallback(async (account: StudentUser) => {
    if (visitLoggedUidRef.current === account.id) return;
    visitLoggedUidRef.current = account.id;
    const visitRef = doc(db, 'visitLogs', account.id);
    try {
      const snap = await getDoc(visitRef);
      if (snap.exists()) {
        const prev = snap.data() as { visitCount?: number };
        await updateDoc(visitRef, {
          visitCount: Number(prev.visitCount || 0) + 1,
          lastVisitedAt: nowStamp(),
          phone: account.phone || '',
          whatsapp: account.whatsapp || '',
          name: account.name,
          department: account.department,
        });
      } else {
        await setDoc(visitRef, {
          uid: account.id,
          email: account.email.toLowerCase(),
          name: account.name,
          department: account.department,
          phone: account.phone || '',
          whatsapp: account.whatsapp || '',
          visitCount: 1,
          lastVisitedAt: nowStamp(),
        });
      }
    } catch (err) {
      console.warn('[RE:SOURCE] Visit log warning:', err);
    }
  }, []);

  // Auth State Restoration via Firebase onAuthStateChanged (with browserLocalPersistence)
  useEffect(() => {
    let active = true;
    let unsubscribeAuth: (() => void) | null = null;

    void persistenceReadyPromise.finally(() => {
      if (!active) return;
      unsubscribeAuth = onAuthStateChanged(auth, async (fbUser) => {
        if (!active) return;
        setStorageStatus('connected');

        if (!fbUser) {
          visitLoggedUidRef.current = null;
          setEmailVerified(false);
          setUser(null);
          setResources([]);
          setRequests([]);
          setPosts([]);
          setLeaderboard([]);
          setTransactions([]);
          setNegotiations([]);
          setPaymentOrders([]);
          setMediationCases([]);
          setMessages([]);
          setNotifications([]);
          setSessionChecked(true);
          return;
        }

        const cleanEmail = String(fbUser.email || '').trim().toLowerCase();
        if (!isPsgCollegeEmail(cleanEmail)) {
          showToast(
            `Access restricted: only ${COLLEGE_INFO.name} (${COLLEGE_INFO.allowedEmailDomain}) emails are permitted.`,
            'error'
          );
          await signOut(auth);
          if (active) {
            setUser(null);
            setEmailVerified(false);
            setSessionChecked(true);
          }
          return;
        }

        setEmailVerified(Boolean(fbUser.emailVerified));

        // If registerAccount is currently writing users/{uid}, use pending profile temporarily until written
        if (registrationPendingRef.current?.uid === fbUser.uid && registrationPendingRef.current.profile) {
          if (active) {
            setUser(registrationPendingRef.current.profile);
            setSessionChecked(true);
          }
          return;
        }

        const userPath = `users/${fbUser.uid}`;
        try {
          const snap = await getDoc(doc(db, 'users', fbUser.uid));
          if (!active) return;

          if (snap.exists()) {
            const d = snap.data() as Record<string, unknown>;
            if (d.banned === true) {
              const reason = typeof d.banReason === 'string' && d.banReason ? `: ${d.banReason}` : '';
              showToast(`Account suspended${reason}`, 'error');
              await signOut(auth);
              setUser(null);
              setSessionChecked(true);
              return;
            }
            const loadedUser: StudentUser = {
              id: fbUser.uid,
              name: String(d.name || fbUser.displayName || cleanEmail.split('@')[0]),
              email: cleanEmail,
              regNo: String(d.regNo || ''),
              department: (DEPARTMENTS.some((dept) => dept.code === d.department)
                ? d.department
                : 'CSE') as DepartmentCode,
              academicYear: (['1st Year', '2nd Year', '3rd Year', '4th Year'].includes(String(d.academicYear))
                ? d.academicYear
                : '2nd Year') as AcademicYear,
              semester: String(d.semester || 'Sem 4'),
              phone: String(d.phone || ''),
              whatsapp: String(d.whatsapp || d.phone || ''),
              role: isMainCreatorEmail(cleanEmail) ? 'admin' : 'student',
              verified: Boolean(d.verified),
              greenPoints: Number(d.greenPoints || 0),
              bio: typeof d.bio === 'string' ? d.bio : '',
              banned: false,
            };
            setUser(loadedUser);
            void recordVisitForUser(loadedUser);
          } else {
            // Create fallback profile doc if Auth user existed without Firestore profile doc
            const fallbackUser: StudentUser = {
              id: fbUser.uid,
              name: fbUser.displayName || cleanEmail.split('@')[0],
              email: cleanEmail,
              regNo: '',
              department: 'CSE',
              academicYear: '2nd Year',
              semester: 'Sem 4',
              phone: '',
              whatsapp: '',
              role: isMainCreatorEmail(cleanEmail) ? 'admin' : 'student',
              verified: false,
              greenPoints: 0,
              bio: '',
              banned: false,
            };
            await setDoc(doc(db, 'users', fbUser.uid), {
              uid: fbUser.uid,
              name: fallbackUser.name,
              email: cleanEmail,
              regNo: '',
              phone: '',
              whatsapp: '',
              department: fallbackUser.department,
              academicYear: fallbackUser.academicYear,
              semester: fallbackUser.semester,
              role: 'student',
              verified: false,
              greenPoints: 0,
              bio: '',
              banned: false,
              createdAt: nowStamp(),
            });
            await setDoc(doc(db, 'leaderboard', fbUser.uid), {
              uid: fbUser.uid,
              name: fallbackUser.name,
              department: fallbackUser.department,
              greenPoints: 0,
              verified: false,
              updatedAt: nowStamp(),
            });
            if (!active) return;
            setUser(fallbackUser);
            void recordVisitForUser(fallbackUser);
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, userPath);
        } finally {
          if (active) {
            setSessionChecked(true);
          }
        }
      });
    });

    return () => {
      active = false;
      if (unsubscribeAuth) unsubscribeAuth();
    };
  }, [recordVisitForUser, showToast]);

  // Real-time Firestore subscriptions (only when authenticated & sessionChecked)
  const uid = user?.id;
  const userEmailLower = user?.email.toLowerCase() || '';

  useEffect(() => {
    if (!sessionChecked || !uid || !auth.currentUser) return;

    const unsubs: Array<() => void> = [];

    // 1. Public Campus Listings
    unsubs.push(
      onSnapshot(
        query(collection(db, 'resources'), limit(100)),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as ResourceItem)
            .sort((a, b) => (b.id > a.id ? 1 : -1));
          setResources(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'resources')
      )
    );

    // 2. Leaderboard
    unsubs.push(
      onSnapshot(
        query(collection(db, 'leaderboard'), limit(100)),
        (snap) => {
          const list = snap.docs
            .map((d) => {
              const data = d.data() as {
                uid?: string;
                name?: string;
                department?: DepartmentCode;
                greenPoints?: number;
                verified?: boolean;
              };
              return {
                id: data.uid || d.id,
                name: data.name || 'PSG iTech Student',
                email: '',
                department: (data.department || 'CSE') as DepartmentCode,
                greenPoints: Number(data.greenPoints || 0),
                verified: Boolean(data.verified),
              } as LeaderboardEntry;
            })
            .sort((a, b) => b.greenPoints - a.greenPoints);
          setLeaderboard(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'leaderboard')
      )
    );

    // 3. Need It? Requests Board
    unsubs.push(
      onSnapshot(
        query(collection(db, 'requests'), limit(100)),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as ResourceRequest & { createdAtMs?: number })
            .sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));
          setRequests(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'requests')
      )
    );

    // 4. Community Posts
    unsubs.push(
      onSnapshot(
        query(collection(db, 'posts'), limit(100)),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as CommunityPost & { createdAtMs?: number })
            .sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));
          setPosts(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'posts')
      )
    );

    // 5. App Config (Announcement + Categories)
    unsubs.push(
      onSnapshot(
        doc(db, 'appConfig', 'campus'),
        (snap) => {
          if (snap.exists()) {
            const d = snap.data() as { announcement?: string; categories?: string[] };
            if (typeof d.announcement === 'string' && d.announcement.trim()) {
              setAnnouncement(d.announcement);
            }
            if (Array.isArray(d.categories) && d.categories.length > 0) {
              setCategories(d.categories);
            }
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'appConfig/campus')
      )
    );

    // Helper for merging buyer & seller private queries cleanly
    const subscribeBuyerSeller = <T extends { id: string; createdAtMs?: number }>(
      colName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>
    ) => {
      if (isMainCreator && emailVerified) {
        unsubs.push(
          onSnapshot(
            query(collection(db, colName), limit(100)),
            (snap) => {
              const items = snap.docs
                .map((d) => d.data() as T)
                .sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));
              setter(items);
            },
            (err) => handleFirestoreError(err, OperationType.LIST, colName)
          )
        );
        return;
      }

      let buyerDocs: T[] = [];
      let sellerDocs: T[] = [];
      const mergeAndSet = () => {
        const map = new Map<string, T>();
        for (const item of [...buyerDocs, ...sellerDocs]) {
          map.set(item.id, item);
        }
        setter(
          Array.from(map.values()).sort(
            (a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0)
          )
        );
      };

      unsubs.push(
        onSnapshot(
          query(collection(db, colName), where('buyerId', '==', uid), limit(100)),
          (snap) => {
            buyerDocs = snap.docs.map((d) => d.data() as T);
            mergeAndSet();
          },
          (err) => handleFirestoreError(err, OperationType.LIST, colName)
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, colName), where('sellerId', '==', uid), limit(100)),
          (snap) => {
            sellerDocs = snap.docs.map((d) => d.data() as T);
            mergeAndSet();
          },
          (err) => handleFirestoreError(err, OperationType.LIST, colName)
        )
      );
    };

    subscribeBuyerSeller<NegotiationOffer>('negotiations', setNegotiations);
    subscribeBuyerSeller<CampusTransaction>('transactions', setTransactions);
    subscribeBuyerSeller<PaymentOrder>('paymentOrders', setPaymentOrders);
    subscribeBuyerSeller<MediationCase>('mediationCases', setMediationCases);

    // 6. Notifications (Recipient-Private)
    {
      let byEmail: AppNotification[] = [];
      let byUid: AppNotification[] = [];
      const mergeNotifs = () => {
        const map = new Map<string, AppNotification>();
        for (const n of [...byEmail, ...byUid]) {
          map.set(n.id, n);
        }
        setNotifications(
          Array.from(map.values()).sort((a, b) => (b.id > a.id ? 1 : -1))
        );
      };
      unsubs.push(
        onSnapshot(
          query(collection(db, 'notifications'), where('recipientEmail', '==', userEmailLower), limit(60)),
          (snap) => {
            byEmail = snap.docs.map((d) => d.data() as AppNotification);
            mergeNotifs();
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'notifications'), where('recipientUid', '==', uid), limit(60)),
          (snap) => {
            byUid = snap.docs.map((d) => d.data() as AppNotification);
            mergeNotifs();
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
        )
      );
    }

    // 7. Direct Messages (Owner-Private)
    unsubs.push(
      onSnapshot(
        query(collection(db, 'messages'), where('ownerUid', '==', uid), limit(100)),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as DirectMessage & { createdAtMs?: number })
            .sort((a, b) => Number(a.createdAtMs || 0) - Number(b.createdAtMs || 0));
          setMessages(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'messages')
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [sessionChecked, uid, userEmailLower, isMainCreator, emailVerified]);

  const refreshState = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      await auth.currentUser.reload();
      setEmailVerified(Boolean(auth.currentUser.emailVerified));
    } catch {
      // Ignore reload errors
    }
  }, []);

  const resendVerificationEmail = useCallback(async (): Promise<boolean> => {
    const fbUser = auth.currentUser;
    if (!fbUser) return false;
    try {
      await sendEmailVerification(fbUser);
      showToast(`Verification email sent to ${fbUser.email}. Click the link in your inbox, then refresh status.`);
      return true;
    } catch (err) {
      showToast(mapFirebaseAuthError(err, 'Could not send verification email right now.'), 'error');
      return false;
    }
  }, [showToast]);

  const reloadAuthUser = useCallback(async (): Promise<boolean> => {
    const fbUser = auth.currentUser;
    if (!fbUser) return false;
    try {
      await fbUser.reload();
      await fbUser.getIdToken(true);
      const verified = Boolean(fbUser.emailVerified);
      setEmailVerified(verified);
      if (verified) {
        showToast('Email verified! Full Main Creator telemetry unlocked.');
      } else {
        showToast('Email is not verified yet. Please click the verification link in your inbox.', 'error');
      }
      return verified;
    } catch {
      showToast('Could not refresh verification status.', 'error');
      return false;
    }
  }, [showToast]);

  const requirePsgUser = (): boolean => {
    if (!user || !auth.currentUser || !isPsgCollegeEmail(user.email)) {
      setAuthModalOpen(true);
      showToast('Please sign in with your @psgitech.ac.in account first.', 'error');
      return false;
    }
    return true;
  };

  const requireMainCreator = (): boolean => {
    if (!requirePsgUser()) return false;
    if (!isMainCreatorEmail(user?.email)) {
      showToast(
        `Access restricted: Only Main Creator ${MAIN_CREATOR.name} (${MAIN_CREATOR.email}) can modify the website.`,
        'error'
      );
      return false;
    }
    if (!auth.currentUser?.emailVerified) {
      showToast(
        'Please verify your Main Creator email first (check your inbox or use the Verify Email button in Admin Portal) to unlock database admin writes.',
        'error'
      );
      return false;
    }
    return true;
  };

  const recordSearchLog = useCallback(
    (queryText: string, department = 'All', category = 'All') => {
      if (!user || !auth.currentUser) return;
      const trimmed = queryText.trim();
      if (!trimmed && department === 'All' && category === 'All') return;
      const label = trimmed || `[Filter] Dept: ${department}, Cat: ${category}`;
      const key = `${label}|${department}|${category}`;
      const now = Date.now();
      if (lastSearchKeyRef.current.key === key && now - lastSearchKeyRef.current.at < 2500) {
        return;
      }
      lastSearchKeyRef.current = { key, at: now };

      const id = makeId('srch');
      void setDoc(doc(db, 'searchLogs', id), {
        id,
        userUid: auth.currentUser.uid,
        userName: user.name.slice(0, 120),
        userEmail: user.email.toLowerCase(),
        query: label.slice(0, 240),
        department,
        category,
        timestamp: nowStamp(),
        createdAtMs: now,
      }).catch((err) => {
        console.warn('[RE:SOURCE] Search log write warning:', err);
      });
      void writeActivityLog('search', `Searched "${label}" (Dept: ${department}, Cat: ${category}).`, label);
    },
    [user, writeActivityLog]
  );

  // Automatic Cross-Department Matching Engine
  const crossDepartmentMatches = useMemo<CrossDeptMatch[]>(() => {
    const matches: CrossDeptMatch[] = [];
    requests.forEach((req) => {
      const keywords = req.title
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length > 3);
      resources.forEach((res) => {
        if (res.status !== 'Available') return;
        const haystack = `${res.name} ${res.description} ${res.category} ${(res.tags || []).join(' ')}`.toLowerCase();
        const hit = keywords.some((kw) => haystack.includes(kw)) || res.category === req.category;
        if (hit && res.department !== req.department) {
          matches.push({
            id: `match-${req.id}-${res.id}`,
            request: req,
            resource: res,
            summary: `${req.department} student needs "${req.title}" — ${res.department} contributor has "${res.name}"`,
          });
        }
      });
    });
    return matches.slice(0, 6);
  }, [requests, resources]);

  const recommendedForMyDept = useMemo(() => {
    const myDept = user?.department || 'RAI';
    return resources.filter((r) => r.status === 'Available' && r.department === myDept).slice(0, 4);
  }, [resources, user]);

  const recommendedAcrossCampus = useMemo(() => {
    const myDept = user?.department || 'RAI';
    return resources
      .filter((r) => r.status === 'Available' && r.department !== myDept)
      .sort((a, b) => b.views - a.views)
      .slice(0, 4);
  }, [resources, user]);

  const departmentStats = useMemo(() => {
    return DEPARTMENTS.map((d) => ({
      ...d,
      count: resources.filter((r) => r.department === d.code).length,
      donatedCount: resources.filter((r) => r.department === d.code && r.action === 'Donate').length,
    }));
  }, [resources]);

  const toggleWishlist = (id: string) => {
    if (!requirePsgUser()) return;
    setWishlist((prev) => {
      const exists = prev.includes(id);
      showToast(exists ? 'Removed from Wishlist' : 'Saved to Wishlist');
      return exists ? prev.filter((item) => item !== id) : [id, ...prev];
    });
  };

  const trackView = (id: string) => {
    setRecentlyViewed((prev) => [id, ...prev.filter((x) => x !== id)].slice(0, 8));
    if (user && auth.currentUser) {
      void updateDoc(doc(db, 'resources', id), { views: increment(1) }).catch(() => {});
    }
  };

  const awardSelfGreenPoints = async (pts: number, extraUserFields?: Record<string, unknown>) => {
    if (!user || !auth.currentUser) return;
    const nextGp = Math.min(1000000, Math.max(0, user.greenPoints + pts));
    const userRef = doc(db, 'users', user.id);
    const lbRef = doc(db, 'leaderboard', user.id);
    try {
      await updateDoc(userRef, {
        ...extraUserFields,
        greenPoints: nextGp,
        updatedAt: nowStamp(),
      });
      await updateDoc(lbRef, {
        greenPoints: nextGp,
        updatedAt: nowStamp(),
      });
      setUser((u) => (u ? { ...u, greenPoints: nextGp, ...(extraUserFields as Partial<StudentUser>) } : u));
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.id}`);
    }
  };

  // --- Resource CRUD ---
  const addOrUpdateResource = async (form: AddResourceInput): Promise<boolean> => {
    if (!requirePsgUser() || !user) return false;
    const originalPrice = Number(form.originalPrice);
    if (!Number.isFinite(originalPrice) || originalPrice < 0) {
      showToast('Original retail MRP must be a valid non-negative number.', 'error');
      return false;
    }

    const expectedPrice = form.action === 'Sell' || form.action === 'Rent' ? Number(form.price) : 0;
    if ((form.action === 'Sell' || form.action === 'Rent') && (!Number.isFinite(expectedPrice) || expectedPrice <= 0)) {
      showToast('Please enter a valid positive price in ₹.', 'error');
      return false;
    }

    const sellerPhone = (form.sellerPhone ?? user.phone ?? '').trim();
    const sellerWhatsapp = (form.sellerWhatsapp ?? user.whatsapp ?? sellerPhone).trim();
    if (!sellerPhone || !sellerWhatsapp) {
      showToast('Please enter both your Phone Number and WhatsApp Number so buyers can contact you.', 'error');
      return false;
    }

    const safeImages = sanitizeImagesForFirestore(form.images);
    const safeVideos = sanitizeVideosForFirestore(form.videos);
    const hasDroppedInlineVideo =
      Array.isArray(form.videos) && form.videos.some((v) => typeof v === 'string' && v.trim().startsWith('data:'));
    if (hasDroppedInlineVideo) {
      showToast('Large inline video files were omitted. Use a YouTube or Google Drive Video URL instead.');
    }

    const tags = Array.from(
      new Set(
        [form.category, form.department, form.action]
          .map((t) => String(t).trim().slice(0, 60))
          .filter(Boolean)
      )
    );

    if (form.id) {
      const path = `resources/${form.id}`;
      try {
        await updateDoc(
          doc(db, 'resources', form.id),
          stripUndefined({
            name: form.name.trim().slice(0, 160),
            description: form.description.trim().slice(0, 2000),
            category: form.category.trim().slice(0, 80),
            images: safeImages,
            videos: safeVideos,
            originalPrice,
            price: expectedPrice,
            negotiable: Boolean(form.negotiable ?? true),
            rentPeriodUnit: form.action === 'Rent' ? form.rentPeriodUnit || 'week' : undefined,
            rentMaxDuration: form.action === 'Rent' ? (form.rentMaxDuration || '').slice(0, 64) : undefined,
            damageFineAmount: form.action === 'Rent' ? Number(form.damageFineAmount ?? 0) : undefined,
            damageFinePolicy: form.action === 'Rent' ? (form.damageFinePolicy || '').slice(0, 600) : undefined,
            borrowDuration: form.borrowDuration ? form.borrowDuration.slice(0, 64) : undefined,
            borrowConditions: form.borrowConditions ? form.borrowConditions.slice(0, 500) : undefined,
            availabilityWindow: form.availabilityWindow ? form.availabilityWindow.slice(0, 80) : undefined,
            deposit: form.deposit !== undefined ? Number(form.deposit) : undefined,
            exchangeFor: form.exchangeFor ? form.exchangeFor.slice(0, 240) : undefined,
            condition: form.condition,
            department: form.department,
            academicYear: form.academicYear,
            semester: form.semester,
            quantity: Math.max(1, Math.min(1000, Math.round(Number(form.quantity) || 1))),
            action: form.action,
            sellerPhone: sellerPhone.slice(0, 24),
            sellerWhatsapp: sellerWhatsapp.slice(0, 24),
            tags,
            updatedAt: nowStamp(),
          })
        );
        if (sellerPhone !== user.phone || sellerWhatsapp !== user.whatsapp) {
          await awardSelfGreenPoints(0, { phone: sellerPhone.slice(0, 24), whatsapp: sellerWhatsapp.slice(0, 24) });
        }
        void writeActivityLog('resource_edited', `Edited listing "${form.name.trim()}".`, form.name.trim());
        showToast('Listing updated successfully.');
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    }

    const newId = makeId('res');
    const path = `resources/${newId}`;
    try {
      const payload = stripUndefined({
        id: newId,
        name: form.name.trim().slice(0, 160),
        description: form.description.trim().slice(0, 2000),
        category: form.category.trim().slice(0, 80),
        images: safeImages,
        videos: safeVideos,
        originalPrice,
        price: expectedPrice,
        negotiable: Boolean(form.negotiable ?? true),
        rentPeriodUnit: form.action === 'Rent' ? form.rentPeriodUnit || 'week' : undefined,
        rentMaxDuration: form.action === 'Rent' ? (form.rentMaxDuration || '').slice(0, 64) : undefined,
        damageFineAmount: form.action === 'Rent' ? Number(form.damageFineAmount ?? 0) : undefined,
        damageFinePolicy: form.action === 'Rent' ? (form.damageFinePolicy || '').slice(0, 600) : undefined,
        borrowDuration: form.borrowDuration ? form.borrowDuration.slice(0, 64) : undefined,
        borrowConditions: form.borrowConditions ? form.borrowConditions.slice(0, 500) : undefined,
        availabilityWindow: form.availabilityWindow ? form.availabilityWindow.slice(0, 80) : undefined,
        deposit: form.deposit !== undefined ? Number(form.deposit) : undefined,
        exchangeFor: form.exchangeFor ? form.exchangeFor.slice(0, 240) : undefined,
        condition: form.condition,
        department: form.department,
        academicYear: form.academicYear,
        semester: form.semester,
        quantity: Math.max(1, Math.min(1000, Math.round(Number(form.quantity) || 1))),
        action: form.action,
        sellerId: user.id,
        sellerName: user.name.slice(0, 120),
        sellerEmail: user.email.toLowerCase(),
        sellerPhone: sellerPhone.slice(0, 24),
        sellerWhatsapp: sellerWhatsapp.slice(0, 24),
        sellerRating: 5,
        verified: Boolean(user.verified),
        status: 'Available' as ResourceStatus,
        views: 0,
        createdAt: nowStamp(),
        tags,
        reviews: [],
      });
      await setDoc(doc(db, 'resources', newId), payload);
      const pts = form.action === 'Donate' ? 100 : 50;
      await awardSelfGreenPoints(pts, {
        phone: sellerPhone.slice(0, 24),
        whatsapp: sellerWhatsapp.slice(0, 24),
      });
      void writeActivityLog('resource_added', `Published "${payload.name}" (${payload.action}).`, payload.name);
      showToast(`Resource published across all 10 departments! Earned +${pts} Green Points.`);
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const updateResourceStatus = async (id: string, status: ResourceStatus) => {
    if (!requirePsgUser() || !user) return;
    const target = resources.find((r) => r.id === id);
    if (target && target.sellerId !== user.id && !isMainCreatorEmail(user.email)) {
      showToast('You can only edit listings you created.', 'error');
      return;
    }
    const path = `resources/${id}`;
    try {
      await updateDoc(doc(db, 'resources', id), {
        status,
        ...(status === 'Available'
          ? {
              reservedByEmail: '',
              reservedByName: '',
              reservedAtMs: 0,
              reservedTxId: '',
              reservedOrderId: '',
              rentedDueAtMs: 0,
            }
          : {}),
        updatedAt: nowStamp(),
      });
      void writeActivityLog('resource_edited', `Changed status of "${target?.name || id}" to ${status}.`, target?.name || id);
      showToast(`Listing marked as ${status}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const deleteResource = async (id: string) => {
    if (!requirePsgUser() || !user) return;
    const target = resources.find((r) => r.id === id);
    if (target && target.sellerId !== user.id && !isMainCreatorEmail(user.email)) {
      showToast('You can only delete listings you created.', 'error');
      return;
    }
    const path = `resources/${id}`;
    try {
      await deleteDoc(doc(db, 'resources', id));
      void writeActivityLog('resource_deleted', `Deleted listing "${target?.name || id}".`, target?.name || id);
      showToast('Listing removed.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  // --- Donate / Borrow / Exchange Requests ---
  const createTransaction = async (
    resource: ResourceItem,
    type: 'Donate' | 'Borrow' | 'Exchange',
    extra?: {
      note?: string;
      counterOffer?: string;
      returnDate?: string;
      buyerPhone?: string;
      buyerWhatsapp?: string;
    }
  ): Promise<boolean> => {
    if (!requirePsgUser() || !user) return false;
    if (
      resource.sellerId === user.id ||
      (resource.sellerEmail && resource.sellerEmail.toLowerCase() === user.email.toLowerCase())
    ) {
      showToast('This is your own listing.', 'error');
      return false;
    }
    if (resource.status !== 'Available' || resource.quantity <= 0) {
      showToast('This resource is currently not available for reservation.', 'error');
      return false;
    }

    const buyerPhone = (extra?.buyerPhone ?? user.phone ?? '').trim();
    const buyerWhatsapp = (extra?.buyerWhatsapp ?? user.whatsapp ?? buyerPhone).trim();
    if (!buyerPhone || !buyerWhatsapp) {
      showToast('Please provide your Phone Number and WhatsApp Number so the seller can contact you.', 'error');
      return false;
    }

    const txId = makeId('tx');
    const path = `transactions/${txId}`;
    const now = Date.now();
    try {
      const txDoc: CampusTransaction & { createdAtMs: number } = stripUndefined({
        id: txId,
        type,
        resourceId: resource.id,
        resourceName: resource.name.slice(0, 160),
        fromDept: resource.department,
        toDept: user.department,
        counterpartName: resource.sellerName.slice(0, 120),
        buyerId: user.id,
        buyerName: user.name.slice(0, 120),
        buyerEmail: user.email.toLowerCase(),
        buyerPhone: buyerPhone.slice(0, 24),
        buyerWhatsapp: buyerWhatsapp.slice(0, 24),
        sellerId: resource.sellerId,
        sellerName: resource.sellerName.slice(0, 120),
        sellerEmail: (resource.sellerEmail || '').toLowerCase(),
        sellerPhone: (resource.sellerPhone || '').slice(0, 24),
        sellerWhatsapp: (resource.sellerWhatsapp || resource.sellerPhone || '').slice(0, 24),
        status: 'Reserved / Pending handover',
        handoverStatus: 'Pending Handover' as const,
        borrowStatus: type === 'Borrow' ? ('Requested' as BorrowLifecycleStatus) : undefined,
        returnDate: extra?.returnDate ? extra.returnDate.slice(0, 64) : undefined,
        note: extra?.note ? extra.note.slice(0, 600) : undefined,
        counterOffer: extra?.counterOffer ? extra.counterOffer.slice(0, 300) : undefined,
        date: nowStamp(),
        amount: 0,
        createdAtMs: now,
      });

      await setDoc(doc(db, 'transactions', txId), txDoc);
      await updateDoc(doc(db, 'resources', resource.id), {
        status: 'Reserved',
        reservedByEmail: user.email.toLowerCase(),
        reservedByName: user.name.slice(0, 120),
        reservedAtMs: now,
        reservedTxId: txId,
        reservedOrderId: '',
      });
      await awardSelfGreenPoints(25, {
        phone: buyerPhone.slice(0, 24),
        whatsapp: buyerWhatsapp.slice(0, 24),
      });

      if (resource.sellerEmail) {
        void sendCampusNotification(
          resource.sellerEmail,
          `${user.name} (${user.department}) requested ${type} for "${resource.name}". Phone: ${buyerPhone}.`,
          resource.sellerId
        );
      }
      void writeActivityLog('borrow_request', `${type} request submitted for "${resource.name}".`, resource.name);
      showToast(`${type} request confirmed (+25 Green Points).`);
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const updateTransactionStatus = async (txId: string, status: string, borrowStatus?: BorrowLifecycleStatus) => {
    if (!requirePsgUser()) return;
    const path = `transactions/${txId}`;
    try {
      await updateDoc(
        doc(db, 'transactions', txId),
        stripUndefined({
          status: status.slice(0, 80),
          borrowStatus,
        })
      );
      showToast(`Updated status to: ${status}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const updateTransactionReturnCheck = async (
    txId: string,
    updates: {
      handoverPhoto?: string;
      returnPhoto?: string;
      aiReturnCheck?: AiReturnCheckResult;
    }
  ) => {
    if (!requirePsgUser()) return;
    const path = `transactions/${txId}`;
    try {
      await updateDoc(doc(db, 'transactions', txId), stripUndefined(updates));
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const chargeDamageFine = async (txId: string, fineAmount: number, damageNote: string): Promise<boolean> => {
    if (!requirePsgUser()) return false;
    const tx = transactions.find((t) => t.id === txId);
    const path = `transactions/${txId}`;
    try {
      await updateDoc(doc(db, 'transactions', txId), {
        damageReported: true,
        damageNote: damageNote.slice(0, 600),
        damageFineAmount: Math.max(0, Math.round(Number(fineAmount) || 0)),
        damageFineStatus: 'Fine Charged',
      });
      if (tx?.buyerEmail) {
        void sendCampusNotification(
          tx.buyerEmail,
          `Seller logged return damage note on "${tx.resourceName}": ₹${Math.round(fineAmount)}. Open Mediation Hub to settle mutually.`,
          tx.buyerId
        );
      }
      showToast(`Damage fine of ₹${Math.round(fineAmount)} charged — buyer must settle with the owner.`);
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const confirmHandover = async (txId: string): Promise<boolean> => {
    if (!requirePsgUser() || !user) return false;
    const tx = transactions.find((t) => t.id === txId);
    if (!tx) {
      showToast('Order not found.', 'error');
      return false;
    }
    if (tx.sellerId !== user.id && !isMainCreatorEmail(user.email)) {
      showToast('Only the seller/owner can confirm handover.', 'error');
      return false;
    }
    const now = Date.now();
    const isRent = tx.type === 'Rent';
    const isBorrow = tx.type === 'Borrow';
    const rentalDays = Math.max(1, Number(tx.rentalDays || 7));
    const dueMs = now + rentalDays * 24 * 60 * 60 * 1000;
    const path = `transactions/${txId}`;
    try {
      await updateDoc(
        doc(db, 'transactions', txId),
        stripUndefined({
          status: isRent ? 'Rented (Active)' : isBorrow ? 'Borrowed (With Borrower)' : 'Completed',
          handoverStatus: isRent || isBorrow ? 'Rented' : 'Completed',
          borrowStatus: isRent || isBorrow ? ('Borrowed (With Borrower)' as BorrowLifecycleStatus) : tx.borrowStatus,
          rentalStartMs: isRent ? now : undefined,
          rentalDueAtMs: isRent ? dueMs : undefined,
          paymentStatus: 'Settled on Handover',
          settlementStatus: 'Settled',
        })
      );

      const resItem = resources.find((r) => r.id === tx.resourceId);
      const nextQty = isRent || isBorrow ? resItem?.quantity ?? 1 : Math.max(0, (resItem?.quantity ?? 1) - 1);
      await updateDoc(
        doc(db, 'resources', tx.resourceId),
        stripUndefined({
          status: (isRent || isBorrow ? 'Rented' : nextQty > 0 ? 'Available' : 'Sold') as ResourceStatus,
          quantity: nextQty,
          rentedDueAtMs: isRent ? dueMs : undefined,
          updatedAt: nowStamp(),
        })
      );

      if (tx.buyerEmail) {
        void sendCampusNotification(
          tx.buyerEmail,
          `${user.name} confirmed campus handover for "${tx.resourceName}"!`,
          tx.buyerId
        );
      }
      void writeActivityLog('payment', `Seller confirmed handover for "${tx.resourceName}".`, tx.resourceName);
      showToast('Handover confirmed!');
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const rejectHandover = async (txId: string): Promise<boolean> => {
    if (!requirePsgUser() || !user) return false;
    const tx = transactions.find((t) => t.id === txId);
    if (!tx) return false;
    const path = `transactions/${txId}`;
    try {
      await updateDoc(doc(db, 'transactions', txId), {
        status: 'Cancelled',
        handoverStatus: 'Rejected',
        paymentStatus: 'Cancelled',
      });
      await updateDoc(doc(db, 'resources', tx.resourceId), {
        status: 'Available',
        reservedByEmail: '',
        reservedByName: '',
        reservedAtMs: 0,
        reservedTxId: '',
        reservedOrderId: '',
        updatedAt: nowStamp(),
      });
      if (tx.buyerEmail) {
        void sendCampusNotification(
          tx.buyerEmail,
          `Reservation for "${tx.resourceName}" was cancelled and the listing is Available again.`,
          tx.buyerId
        );
      }
      showToast('Reservation cancelled — item is Available again.');
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const confirmReturn = async (txId: string): Promise<boolean> => {
    if (!requirePsgUser()) return false;
    const tx = transactions.find((t) => t.id === txId);
    if (!tx) return false;
    const path = `transactions/${txId}`;
    try {
      await updateDoc(doc(db, 'transactions', txId), {
        status: 'Returned',
        handoverStatus: 'Returned',
        borrowStatus: 'Returned',
        returnDate: nowStamp(),
      });
      await updateDoc(doc(db, 'resources', tx.resourceId), {
        status: 'Available',
        reservedByEmail: '',
        reservedByName: '',
        reservedAtMs: 0,
        reservedTxId: '',
        reservedOrderId: '',
        rentedDueAtMs: 0,
        updatedAt: nowStamp(),
      });
      if (tx.buyerEmail) {
        void sendCampusNotification(
          tx.buyerEmail,
          `Owner confirmed return of "${tx.resourceName}". Thank you for caring for campus kits!`,
          tx.buyerId
        );
      }
      showToast('Return confirmed — item is Available again.');
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  // --- Campus Handover & Mutual Deal Orders ---
  const createPaymentOrder = async (payload: CreatePaymentOrderPayload): Promise<CreatePaymentOrderResult> => {
    if (!requirePsgUser() || !user) {
      return { ok: false, error: 'Please sign in with @psgitech.ac.in to continue.' };
    }

    const now = Date.now();
    const buyerPhone = (payload.buyerPhone ?? user.phone ?? '').trim();
    const buyerWhatsapp = (payload.buyerWhatsapp ?? user.whatsapp ?? buyerPhone).trim();

    if (payload.actionType === 'Fine') {
      if (!payload.fineTxId) {
        return { ok: false, error: 'Missing rental transaction reference for damage fine settlement.' };
      }
      const fineTx = transactions.find((t) => t.id === payload.fineTxId);
      if (!fineTx) {
        return { ok: false, error: 'Rental transaction not found.' };
      }
      const amountInr = Math.max(0, Math.round(Number(fineTx.damageFineAmount || 0)));
      const orderId = makeId('ord');
      const refCode = `HANDOVER-${orderId.slice(-6).toUpperCase()}`;
      const order: PaymentOrder = stripUndefined({
        id: orderId,
        gateway: 'campus_handover' as const,
        actionType: 'Fine' as const,
        resourceId: fineTx.resourceId,
        resourceName: fineTx.resourceName,
        fineTxId: fineTx.id,
        buyerId: user.id,
        buyerEmail: user.email.toLowerCase(),
        buyerName: user.name,
        sellerId: fineTx.sellerId || fineTx.sellerEmail || user.id,
        sellerEmail: fineTx.sellerEmail,
        sellerName: fineTx.sellerName || fineTx.counterpartName,
        amountInr,
        amountPaise: amountInr * 100,
        paymentMethod: payload.paymentMethod,
        status: 'Campus Handover' as const,
        settlementMode: 'campus_handover' as const,
        settlementStatus: 'Campus Handover' as const,
        createdAt: nowStamp(),
        expiresAt: now + 48 * 60 * 60 * 1000,
        paidAt: nowStamp(),
        transactionId: fineTx.id,
      });

      try {
        await setDoc(doc(db, 'paymentOrders', orderId), order);
        await updateDoc(doc(db, 'transactions', fineTx.id), {
          damageFineStatus: 'Paid by Buyer',
          damageFinePaymentMethod: payload.paymentMethod,
          damageFinePaymentRef: refCode,
        });
        const relatedCase = mediationCases.find((m) => m.transactionId === fineTx.id);
        if (relatedCase) {
          await updateDoc(doc(db, 'mediationCases', relatedCase.id), {
            status: 'Paid',
            agreedFineAmount: amountInr,
            updatedAt: nowStamp(),
          });
        }
        if (fineTx.sellerEmail) {
          void sendCampusNotification(
            fineTx.sellerEmail,
            `${user.name} settled damage fine (₹${amountInr}) for "${fineTx.resourceName}" via ${payload.paymentMethod}.`,
            fineTx.sellerId
          );
        }
        showToast(`Damage fine settled via ${payload.paymentMethod}!`);
        return { ok: true, order };
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `paymentOrders/${orderId}`);
      }
    }

    // Purchase or Rent
    if (!buyerPhone || !buyerWhatsapp) {
      return { ok: false, error: 'Please enter both Phone and WhatsApp numbers for seller handover coordination.' };
    }

    let item = resources.find((r) => r.id === payload.resourceId);
    if (!item) {
      try {
        const snap = await getDoc(doc(db, 'resources', payload.resourceId));
        if (snap.exists()) item = snap.data() as ResourceItem;
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `resources/${payload.resourceId}`);
      }
    }
    if (!item) {
      return { ok: false, error: 'Listing no longer exists.' };
    }
    if (item.sellerId === user.id || item.sellerEmail?.toLowerCase() === user.email.toLowerCase()) {
      return { ok: false, error: 'You cannot reserve or purchase your own listing.' };
    }
    if (item.status !== 'Available' || item.quantity <= 0) {
      return { ok: false, error: `This listing is currently ${item.status}.` };
    }

    const rentalDays =
      payload.actionType === 'Rent'
        ? Math.max(1, Math.min(365, Math.floor(payload.rentalDays || (payload.rentWeeks ? payload.rentWeeks * 7 : 7))))
        : undefined;

    const acceptedNeg = payload.negotiationId
      ? negotiations.find((n) => n.id === payload.negotiationId)
      : negotiations.find(
          (n) =>
            n.resourceId === item!.id &&
            n.status === 'Accepted' &&
            Boolean(n.agreedPrice) &&
            !n.purchasedTxId &&
            (n.buyerId === user.id || n.buyerEmail?.toLowerCase() === user.email.toLowerCase())
        );

    const basePrice = acceptedNeg?.agreedPrice || item.price;
    const amountInr =
      payload.actionType === 'Rent'
        ? Math.max(
            1,
            Math.round((item.rentPeriodUnit === 'month' ? basePrice / 30 : basePrice / 7) * (rentalDays || 7))
          )
        : Math.max(0, Math.round(basePrice));

    const orderId = makeId('ord');
    const txId = makeId('tx');
    const refCode = `CAMPUS-${orderId.slice(-6).toUpperCase()}`;

    const order: PaymentOrder = stripUndefined({
      id: orderId,
      gateway: 'campus_handover' as const,
      actionType: payload.actionType,
      resourceId: item.id,
      resourceName: item.name.slice(0, 160),
      negotiationId: acceptedNeg?.id || payload.negotiationId,
      buyerId: user.id,
      buyerEmail: user.email.toLowerCase(),
      buyerName: user.name.slice(0, 120),
      sellerId: item.sellerId,
      sellerEmail: (item.sellerEmail || '').toLowerCase(),
      sellerName: item.sellerName.slice(0, 120),
      listedPriceInr: item.price,
      amountInr,
      amountPaise: amountInr * 100,
      paymentMethod: payload.paymentMethod,
      status: 'Campus Handover' as const,
      settlementSellerId: item.sellerId,
      settlementSellerName: item.sellerName.slice(0, 120),
      settlementSellerEmail: (item.sellerEmail || '').toLowerCase(),
      settlementMode: 'campus_handover' as const,
      settlementStatus: 'Campus Handover' as const,
      rentalDays,
      rentDuration: rentalDays ? `${rentalDays} Day(s)` : undefined,
      rentReturnDate: payload.rentReturnDate,
      rentMutualNote: payload.rentMutualNote,
      buyerPhone: buyerPhone.slice(0, 24),
      buyerWhatsapp: buyerWhatsapp.slice(0, 24),
      createdAt: nowStamp(),
      expiresAt: now + 48 * 60 * 60 * 1000,
      transactionId: txId,
    });

    const txType: CampusTransaction['type'] = payload.actionType === 'Rent' ? 'Rent' : 'Purchase';
    const txDoc: CampusTransaction & { createdAtMs: number } = stripUndefined({
      id: txId,
      type: txType,
      resourceId: item.id,
      resourceName: item.name.slice(0, 160),
      fromDept: item.department,
      toDept: user.department,
      counterpartName: item.sellerName.slice(0, 120),
      buyerId: user.id,
      buyerName: user.name.slice(0, 120),
      buyerEmail: user.email.toLowerCase(),
      buyerPhone: buyerPhone.slice(0, 24),
      buyerWhatsapp: buyerWhatsapp.slice(0, 24),
      sellerId: item.sellerId,
      sellerName: item.sellerName.slice(0, 120),
      sellerEmail: (item.sellerEmail || '').toLowerCase(),
      sellerPhone: (item.sellerPhone || '').slice(0, 24),
      sellerWhatsapp: (item.sellerWhatsapp || item.sellerPhone || '').slice(0, 24),
      paymentMethod: payload.paymentMethod,
      paymentReference: refCode,
      paymentOrderId: orderId,
      paymentStatus: 'Campus Handover' as const,
      settlementSellerId: item.sellerId,
      settlementSellerName: item.sellerName.slice(0, 120),
      settlementSellerEmail: (item.sellerEmail || '').toLowerCase(),
      settlementMode: 'campus_handover' as const,
      settlementStatus: 'Campus Handover' as const,
      negotiationId: acceptedNeg?.id || payload.negotiationId,
      status: 'Reserved / Pending handover',
      handoverStatus: 'Pending Handover' as const,
      rentDuration: rentalDays ? `${rentalDays} Day(s)` : undefined,
      rentalDays,
      returnDate: payload.rentReturnDate,
      note: payload.rentMutualNote ? payload.rentMutualNote.slice(0, 600) : undefined,
      date: nowStamp(),
      amount: amountInr,
      createdAtMs: now,
    });

    try {
      await setDoc(doc(db, 'paymentOrders', orderId), order);
      await setDoc(doc(db, 'transactions', txId), txDoc);
      await updateDoc(doc(db, 'resources', item.id), {
        status: 'Reserved',
        reservedByEmail: user.email.toLowerCase(),
        reservedByName: user.name.slice(0, 120),
        reservedAtMs: now,
        reservedTxId: txId,
        reservedOrderId: orderId,
      });

      if (acceptedNeg) {
        await updateDoc(doc(db, 'negotiations', acceptedNeg.id), {
          purchasedTxId: txId,
        });
      }

      if (buyerPhone !== user.phone || buyerWhatsapp !== user.whatsapp) {
        await awardSelfGreenPoints(0, {
          phone: buyerPhone.slice(0, 24),
          whatsapp: buyerWhatsapp.slice(0, 24),
        });
      }

      if (item.sellerEmail) {
        void sendCampusNotification(
          item.sellerEmail,
          `${user.name} reserved "${item.name}" for ₹${amountInr} (${payload.paymentMethod}). Confirm handover in Dashboard!`,
          item.sellerId
        );
      }
      void writeActivityLog('payment', `Reserved "${item.name}" (₹${amountInr}, ${payload.paymentMethod}).`, item.name);
      showToast(`Reserved / Pending handover with seller (${payload.paymentMethod})!`);
      return { ok: true, order };
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `paymentOrders/${orderId}`);
    }
  };

  const cancelPaymentOrder = async (orderId: string) => {
    if (!requirePsgUser()) return;
    const ord = paymentOrders.find((o) => o.id === orderId);
    try {
      await updateDoc(doc(db, 'paymentOrders', orderId), {
        status: 'Cancelled',
        settlementStatus: 'Cancelled',
        failureReason: 'Cancelled by user',
      });
      if (ord?.resourceId) {
        await updateDoc(doc(db, 'resources', ord.resourceId), {
          status: 'Available',
          reservedByEmail: '',
          reservedByName: '',
          reservedAtMs: 0,
          reservedTxId: '',
          reservedOrderId: '',
        });
      }
      if (ord?.transactionId) {
        await updateDoc(doc(db, 'transactions', ord.transactionId), {
          status: 'Cancelled',
          handoverStatus: 'Cancelled',
          paymentStatus: 'Cancelled',
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `paymentOrders/${orderId}`);
    }
  };

  const openQuickCheckout = (
    item: ResourceItem,
    options?: {
      negotiationId?: string;
      amountInr?: number;
      rentalDays?: number;
      rentWeeks?: number;
      rentReturnDate?: string;
      rentMutualNote?: string;
      paymentMethod?: PaymentMethod;
      buyerPhone?: string;
      buyerWhatsapp?: string;
    }
  ) => {
    if (!requirePsgUser() || !user) return;
    if (
      item.sellerId === user.id ||
      (item.sellerEmail && item.sellerEmail.toLowerCase() === user.email.toLowerCase())
    ) {
      showToast('This is your own listing.', 'error');
      return;
    }
    if (item.status === 'Reserved') {
      showToast('This resource is Reserved / Pending handover with another buyer.', 'error');
      return;
    }
    if (item.status === 'Rented') {
      showToast('This resource is currently Rented out.', 'error');
      return;
    }
    if (item.status === 'Sold' || item.status === 'Paused' || item.quantity <= 0) {
      showToast(item.status === 'Paused' ? 'This listing is currently paused.' : 'This resource is already Sold Out.', 'error');
      return;
    }

    const acceptedNeg = options?.negotiationId
      ? negotiations.find((n) => n.id === options.negotiationId)
      : negotiations.find(
          (n) =>
            n.resourceId === item.id &&
            n.status === 'Accepted' &&
            Boolean(n.agreedPrice) &&
            !n.purchasedTxId &&
            (n.buyerId === user.id || n.buyerEmail?.toLowerCase() === user.email.toLowerCase())
        );

    const rentalDays = Math.max(
      1,
      Math.min(365, Math.floor(options?.rentalDays || (options?.rentWeeks ? options.rentWeeks * 7 : 7)))
    );
    const rentWeeks = Math.max(1, Math.round((rentalDays / 7) * 10) / 10);
    const calcRentalTotal = (unitPrice: number) => {
      const perDay = item.rentPeriodUnit === 'month' ? unitPrice / 30 : unitPrice / 7;
      return Math.max(1, Math.round(perDay * rentalDays));
    };
    const listedTotal = item.action === 'Rent' ? calcRentalTotal(item.price) : item.price;
    const finalAmount =
      options?.amountInr ??
      (acceptedNeg?.agreedPrice
        ? item.action === 'Rent'
          ? calcRentalTotal(acceptedNeg.agreedPrice)
          : acceptedNeg.agreedPrice
        : listedTotal);

    setQuickCheckoutRequest({
      actionType: item.action === 'Rent' ? 'Rent' : 'Purchase',
      resourceId: item.id,
      resourceName: item.name,
      sellerName: item.sellerName,
      sellerEmail: item.sellerEmail,
      sellerDepartment: item.department,
      listedPriceInr: listedTotal,
      amountInr: finalAmount,
      paymentMethod:
        options?.paymentMethod ||
        (item.action === 'Rent' ? 'Mutual Deal (Settle with Owner)' : 'Cash on Campus Handover'),
      negotiationId: acceptedNeg?.id || options?.negotiationId,
      rentalDays: item.action === 'Rent' ? rentalDays : undefined,
      rentWeeks: item.action === 'Rent' ? rentWeeks : undefined,
      rentReturnDate: options?.rentReturnDate,
      rentMutualNote: options?.rentMutualNote,
      buyerPhone: options?.buyerPhone ?? user.phone ?? '',
      buyerWhatsapp: options?.buyerWhatsapp ?? user.whatsapp ?? user.phone ?? '',
    });
  };

  const closeQuickCheckout = () => setQuickCheckoutRequest(null);

  // --- Buyer-Seller Negotiations ---
  const submitNegotiation = async (
    resource: ResourceItem,
    offeredPrice: number,
    message: string,
    buyerPhoneInput?: string,
    buyerWhatsappInput?: string
  ): Promise<boolean> => {
    if (!requirePsgUser() || !user) return false;
    const priceNum = Math.round(Number(offeredPrice));
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      showToast('Please enter a valid positive negotiation price in ₹.', 'error');
      return false;
    }
    const buyerPhone = (buyerPhoneInput ?? user.phone ?? '').trim();
    const buyerWhatsapp = (buyerWhatsappInput ?? user.whatsapp ?? buyerPhone).trim();
    if (!buyerPhone || !buyerWhatsapp) {
      showToast('Please enter your Phone & WhatsApp number so the seller can contact you back.', 'error');
      return false;
    }

    const negId = makeId('neg');
    const now = Date.now();
    const path = `negotiations/${negId}`;
    try {
      const negDoc: NegotiationOffer & { createdAtMs: number } = stripUndefined({
        id: negId,
        resourceId: resource.id,
        resourceName: resource.name.slice(0, 160),
        listedPrice: resource.price,
        offeredPrice: priceNum,
        buyerId: user.id,
        buyerName: user.name.slice(0, 120),
        buyerEmail: user.email.toLowerCase(),
        buyerPhone: buyerPhone.slice(0, 24),
        buyerWhatsapp: buyerWhatsapp.slice(0, 24),
        buyerDept: user.department,
        sellerId: resource.sellerId,
        sellerName: resource.sellerName.slice(0, 120),
        sellerEmail: (resource.sellerEmail || '').toLowerCase(),
        sellerPhone: (resource.sellerPhone || '').slice(0, 24),
        sellerWhatsapp: (resource.sellerWhatsapp || resource.sellerPhone || '').slice(0, 24),
        sellerDept: resource.department,
        message: message.trim().slice(0, 600),
        status: 'Pending' as const,
        lastActorRole: 'buyer' as const,
        history: [
          {
            id: makeId('nh'),
            actorRole: 'buyer' as const,
            actorName: user.name,
            price: priceNum,
            action: 'Offer' as const,
            message: message.trim().slice(0, 300),
            timestamp: nowStamp(),
          },
        ],
        date: nowStamp(),
        createdAtMs: now,
      });

      await setDoc(doc(db, 'negotiations', negId), negDoc);
      if (buyerPhone !== user.phone || buyerWhatsapp !== user.whatsapp) {
        await awardSelfGreenPoints(0, { phone: buyerPhone.slice(0, 24), whatsapp: buyerWhatsapp.slice(0, 24) });
      }
      if (resource.sellerEmail) {
        void sendCampusNotification(
          resource.sellerEmail,
          `${user.name} offered ₹${priceNum} for "${resource.name}". Review in Dashboard!`,
          resource.sellerId
        );
      }
      void writeActivityLog('negotiation', `Offered ₹${priceNum} on "${resource.name}".`, resource.name);
      showToast(`Negotiation offer of ₹${priceNum} sent to ${resource.sellerName}!`);
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const respondNegotiation = async (
    negId: string,
    status: NegotiationOffer['status'],
    counterPrice?: number,
    message?: string
  ): Promise<boolean> => {
    if (!requirePsgUser() || !user) return false;
    const neg = negotiations.find((n) => n.id === negId);
    if (!neg) {
      showToast('Negotiation thread not found.', 'error');
      return false;
    }

    const isSeller = neg.sellerId === user.id || neg.sellerEmail?.toLowerCase() === user.email.toLowerCase();
    const actorRole: 'buyer' | 'seller' = isSeller ? 'seller' : 'buyer';
    const nextPrice =
      status === 'Countered' && counterPrice
        ? Math.max(1, Math.round(counterPrice))
        : status === 'Accepted'
        ? neg.counterPrice || neg.offeredPrice
        : neg.offeredPrice;

    const historyEntry = {
      id: makeId('nh'),
      actorRole,
      actorName: user.name,
      price: nextPrice,
      action: status === 'Countered' ? ('Counter' as const) : status === 'Accepted' ? ('Accepted' as const) : ('Declined' as const),
      message: (message || '').slice(0, 300),
      timestamp: nowStamp(),
    };

    const path = `negotiations/${negId}`;
    try {
      await updateDoc(
        doc(db, 'negotiations', negId),
        stripUndefined({
          status,
          counterPrice: status === 'Countered' ? nextPrice : neg.counterPrice,
          agreedPrice: status === 'Accepted' ? nextPrice : neg.agreedPrice,
          lastActorRole: actorRole,
          history: [...(neg.history || []), historyEntry].slice(-50),
        })
      );

      const targetEmail = isSeller ? neg.buyerEmail : neg.sellerEmail;
      const targetUid = isSeller ? neg.buyerId : neg.sellerId;
      if (targetEmail) {
        void sendCampusNotification(
          targetEmail,
          `${user.name} ${status.toLowerCase()} negotiation on "${neg.resourceName}" (${status === 'Countered' ? `₹${nextPrice}` : status}).`,
          targetUid
        );
      }
      showToast(
        status === 'Countered' && counterPrice
          ? `Counter-offer of ₹${Math.round(counterPrice)} sent.`
          : `Negotiation marked ${status}.`
      );
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  // --- Mediation Hub ---
  const initiateMediation = async (transactionId: string): Promise<MediationCase | null> => {
    if (!requirePsgUser() || !user) return null;
    const existing = mediationCases.find((m) => m.transactionId === transactionId);
    if (existing) return existing;

    const tx = transactions.find((t) => t.id === transactionId);
    if (!tx) {
      showToast('Transaction not found for mediation.', 'error');
      return null;
    }
    const resItem = resources.find((r) => r.id === tx.resourceId);
    const caseId = makeId('med');
    const path = `mediationCases/${caseId}`;

    const newCase: MediationCase = stripUndefined({
      id: caseId,
      transactionId: tx.id,
      resourceId: tx.resourceId,
      resourceName: tx.resourceName,
      resourceCategory: resItem?.category || 'Campus Equipment',
      initialValue: Math.max(0, resItem?.originalPrice || tx.amount || 500),
      buyerId: tx.buyerId,
      buyerEmail: (tx.buyerEmail || '').toLowerCase(),
      buyerName: tx.buyerName || 'Student Buyer',
      sellerId: tx.sellerId,
      sellerEmail: (tx.sellerEmail || '').toLowerCase(),
      sellerName: tx.sellerName || tx.counterpartName || 'Seller',
      status: 'Open' as const,
      messages: [
        {
          id: makeId('mm'),
          senderEmail: user.email.toLowerCase(),
          senderName: user.name,
          senderRole: (tx.sellerId === user.id ? 'seller' : 'buyer') as 'buyer' | 'seller',
          text: `Opened mutual Mediation Hub discussion for "${tx.resourceName}".`,
          timestamp: nowStamp(),
        },
      ],
      createdAt: nowStamp(),
      updatedAt: nowStamp(),
    });

    try {
      await setDoc(doc(db, 'mediationCases', caseId), newCase);
      return newCase;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const sendMediationMessage = async (
    caseId: string,
    text: string,
    suggestedFineAmount?: number
  ): Promise<boolean> => {
    if (!requirePsgUser() || !user || !text.trim()) return false;
    const mc = mediationCases.find((m) => m.id === caseId);
    if (!mc) {
      showToast('Mediation case not found.', 'error');
      return false;
    }
    const isSeller = mc.sellerId === user.id || mc.sellerEmail.toLowerCase() === user.email.toLowerCase();
    const role: 'buyer' | 'seller' | 'system' = isMainCreatorEmail(user.email)
      ? 'system'
      : isSeller
      ? 'seller'
      : 'buyer';

    const msgObj = stripUndefined({
      id: makeId('mm'),
      senderEmail: user.email.toLowerCase(),
      senderName: user.name,
      senderRole: role,
      text: text.trim().slice(0, 500),
      suggestedFineAmount: suggestedFineAmount !== undefined ? Math.max(0, Math.round(suggestedFineAmount)) : undefined,
      timestamp: nowStamp(),
    });

    const path = `mediationCases/${caseId}`;
    try {
      await updateDoc(
        doc(db, 'mediationCases', caseId),
        stripUndefined({
          status: suggestedFineAmount !== undefined ? 'Proposed' : mc.status,
          proposedFineAmount:
            suggestedFineAmount !== undefined ? Math.max(0, Math.round(suggestedFineAmount)) : mc.proposedFineAmount,
          proposedByEmail: suggestedFineAmount !== undefined ? user.email.toLowerCase() : mc.proposedByEmail,
          messages: [...mc.messages, msgObj].slice(-200),
          updatedAt: nowStamp(),
        })
      );
      void writeActivityLog('mediation_message', `Sent mediation message on "${mc.resourceName}".`, mc.resourceName);
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const acceptMediationFine = async (caseId: string, amount?: number): Promise<boolean> => {
    if (!requirePsgUser() || !user) return false;
    const mc = mediationCases.find((m) => m.id === caseId);
    if (!mc) return false;
    const agreed = Math.max(0, Math.round(Number(amount ?? mc.proposedFineAmount ?? 0)));
    const path = `mediationCases/${caseId}`;
    try {
      await updateDoc(doc(db, 'mediationCases', caseId), {
        status: 'Agreed',
        agreedFineAmount: agreed,
        messages: [
          ...mc.messages,
          {
            id: makeId('mm'),
            senderEmail: user.email.toLowerCase(),
            senderName: user.name,
            senderRole: mc.sellerId === user.id ? 'seller' : 'buyer',
            text: `Agreed mutually on settlement amount: ₹${agreed}.`,
            suggestedFineAmount: agreed,
            timestamp: nowStamp(),
          },
        ].slice(-200),
        updatedAt: nowStamp(),
      });
      await updateDoc(doc(db, 'transactions', mc.transactionId), {
        damageFineAmount: agreed,
        damageFineStatus: agreed > 0 ? 'Fine Charged' : 'None',
      });
      showToast('Mutual settlement agreed in Mediation Hub!');
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  // --- Reviews, Requests, Community, Messages, Admin ---
  const addReview = async (resourceId: string, rating: number, text: string) => {
    if (!requirePsgUser() || !user || !text.trim()) return;
    const target = resources.find((r) => r.id === resourceId);
    if (!target) return;

    const nextReviews = [
      ...(target.reviews || []),
      {
        id: makeId('rev'),
        author: user.name,
        department: user.department,
        rating: Math.max(1, Math.min(5, Math.round(rating))),
        text: text.trim().slice(0, 500),
        date: nowStamp(),
      },
    ].slice(-100);
    const avg =
      Math.round((nextReviews.reduce((acc, r) => acc + r.rating, 0) / nextReviews.length) * 10) / 10;

    const path = `resources/${resourceId}`;
    try {
      await updateDoc(doc(db, 'resources', resourceId), {
        reviews: nextReviews,
        sellerRating: avg,
      });
      showToast('Rating & review added!');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const addRequest = async (reqForm: Omit<ResourceRequest, 'id' | 'requesterName' | 'createdAt' | 'responses'>) => {
    if (!requirePsgUser() || !user) return;
    const reqId = makeId('req');
    const path = `requests/${reqId}`;
    try {
      await setDoc(doc(db, 'requests', reqId), {
        id: reqId,
        requesterId: user.id,
        title: reqForm.title.trim().slice(0, 160),
        description: reqForm.description.trim().slice(0, 1200),
        category: reqForm.category.trim().slice(0, 80),
        department: reqForm.department,
        academicYear: reqForm.academicYear,
        budget: Math.max(0, Number(reqForm.budget) || 0),
        condition: String(reqForm.condition || 'Any').slice(0, 40),
        urgency: reqForm.urgency,
        requesterName: user.name.slice(0, 120),
        createdAt: nowStamp(),
        createdAtMs: Date.now(),
        responses: 0,
      });
      showToast('Requirement posted on Need It? Board.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const respondToRequest = async (reqId: string) => {
    if (!requirePsgUser()) return;
    const path = `requests/${reqId}`;
    try {
      await updateDoc(doc(db, 'requests', reqId), { responses: increment(1) });
      showToast('Response sent to PSG iTech requester.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const addPost = async (postForm: { title: string; body: string; channel: string; type: string }) => {
    if (!requirePsgUser() || !user) return;
    const postId = makeId('post');
    const path = `posts/${postId}`;
    try {
      await setDoc(doc(db, 'posts', postId), {
        id: postId,
        authorId: user.id,
        author: user.name.slice(0, 120),
        authorEmail: user.email.toLowerCase(),
        department: user.department,
        channel: postForm.channel.slice(0, 60),
        type: postForm.type.slice(0, 60),
        title: postForm.title.trim().slice(0, 180),
        body: postForm.body.trim().slice(0, 3000),
        likes: 0,
        comments: [],
        createdAt: nowStamp(),
        createdAtMs: Date.now(),
      });
      void writeActivityLog('post', `Published community post "${postForm.title.trim()}".`, postForm.title.trim());
      showToast('Published to PSG iTech Community.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const likePost = async (postId: string) => {
    if (!requirePsgUser()) return;
    const path = `posts/${postId}`;
    try {
      await updateDoc(doc(db, 'posts', postId), { likes: increment(1) });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const addComment = async (postId: string, text: string) => {
    if (!requirePsgUser() || !user || !text.trim()) return;
    const target = posts.find((p) => p.id === postId);
    if (!target) return;
    const nextComments = [
      ...(target.comments || []),
      {
        id: makeId('cmt'),
        author: user.name.slice(0, 120),
        authorDept: user.department,
        text: text.trim().slice(0, 600),
        time: nowStamp(),
      },
    ].slice(-100);
    const path = `posts/${postId}`;
    try {
      await updateDoc(doc(db, 'posts', postId), { comments: nextComments });
      void writeActivityLog('comment', `Commented on "${target.title}".`, target.title);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const sendMessage = async (withName: string, text: string) => {
    if (!requirePsgUser() || !user || !text.trim()) return;
    const msgId = makeId('msg');
    const path = `messages/${msgId}`;
    try {
      await setDoc(doc(db, 'messages', msgId), {
        id: msgId,
        ownerUid: user.id,
        ownerEmail: user.email.toLowerCase(),
        withName: withName.trim().slice(0, 140),
        text: text.trim().slice(0, 1200),
        sender: 'me',
        time: nowStamp(),
        createdAtMs: Date.now(),
      });
      showToast(`Message sent to ${withName}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const blockUser = (name: string) => {
    setBlockedUsers((prev) => (prev.includes(name) ? prev : [...prev, name]));
    showToast(`Muted / blocked ${name} locally.`);
  };

  const addReport = async (target: string, reason: string) => {
    if (!requirePsgUser() || !user) return;
    const reportId = makeId('rep');
    const path = `reports/${reportId}`;
    try {
      await setDoc(doc(db, 'reports', reportId), {
        id: reportId,
        reporterUid: user.id,
        target: target.trim().slice(0, 200),
        reason: reason.trim().slice(0, 500),
        status: 'Open',
        createdAt: nowStamp(),
      });
      void writeActivityLog('report', `Filed report on "${target}": ${reason}`, target);
      showToast(`Report logged for Main Creator (${MAIN_CREATOR.name}) review.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const resolveReport = async (id: string) => {
    if (!requireMainCreator()) return;
    const path = `reports/${id}`;
    try {
      await updateDoc(doc(db, 'reports', id), { status: 'Resolved' });
      void writeActivityLog('admin_action', `Main Creator resolved report ${id}.`, id);
      showToast('Report marked resolved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const addCategory = async (name: string) => {
    if (!requireMainCreator()) return;
    const trimmed = name.trim().slice(0, 80);
    if (!trimmed) return;
    if (categories.includes(trimmed)) return;
    const nextCats = [...categories, trimmed].slice(0, 40);
    try {
      await setDoc(
        doc(db, 'appConfig', 'campus'),
        {
          docType: 'campus_settings',
          announcement,
          categories: nextCats,
          updatedAt: nowStamp(),
        },
        { merge: true }
      );
      setCategories(nextCats);
      void writeActivityLog('admin_action', `Added category "${trimmed}".`, trimmed);
      showToast(`Added category "${trimmed}".`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'appConfig/campus');
    }
  };

  const deleteCategory = async (name: string) => {
    if (!requireMainCreator()) return;
    const nextCats = categories.filter((c) => c !== name);
    if (nextCats.length === 0) return;
    try {
      await setDoc(
        doc(db, 'appConfig', 'campus'),
        {
          docType: 'campus_settings',
          announcement,
          categories: nextCats,
          updatedAt: nowStamp(),
        },
        { merge: true }
      );
      setCategories(nextCats);
      void writeActivityLog('admin_action', `Deleted category "${name}".`, name);
      showToast(`Removed category "${name}".`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'appConfig/campus');
    }
  };

  const editPost = async (
    postId: string,
    updates: { title: string; body: string; channel?: string }
  ): Promise<boolean> => {
    if (!requireMainCreator()) return false;
    const path = `posts/${postId}`;
    try {
      await updateDoc(
        doc(db, 'posts', postId),
        stripUndefined({
          title: updates.title.trim().slice(0, 180),
          body: updates.body.trim().slice(0, 3000),
          channel: updates.channel ? updates.channel.slice(0, 60) : undefined,
        })
      );
      void writeActivityLog('admin_action', `Updated post "${updates.title.trim()}".`, postId);
      showToast('Post updated by Main Creator.');
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const deletePost = async (postId: string): Promise<boolean> => {
    if (!requireMainCreator()) return false;
    const path = `posts/${postId}`;
    try {
      await deleteDoc(doc(db, 'posts', postId));
      void writeActivityLog('admin_action', `Deleted post ${postId}.`, postId);
      showToast('Post deleted by Main Creator.');
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const deleteComment = async (postId: string, commentId: string): Promise<boolean> => {
    if (!requireMainCreator()) return false;
    const target = posts.find((p) => p.id === postId);
    if (!target) return false;
    const path = `posts/${postId}`;
    try {
      await updateDoc(doc(db, 'posts', postId), {
        comments: (target.comments || []).filter((c) => c.id !== commentId),
      });
      showToast('Comment removed by Main Creator.');
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const toggleBanUser = async (targetUidOrEmail: string, banned: boolean, banReason?: string): Promise<boolean> => {
    if (!requireMainCreator()) return false;
    const path = `users/${targetUidOrEmail}`;
    try {
      await updateDoc(doc(db, 'users', targetUidOrEmail), {
        banned,
        banReason: banned ? (banReason || 'Suspended by Main Creator').slice(0, 300) : '',
        updatedAt: nowStamp(),
      });
      void writeActivityLog('admin_action', `${banned ? 'Banned' : 'Unbanned'} account ${targetUidOrEmail}.`, targetUidOrEmail);
      showToast(banned ? 'Suspended student account.' : 'Restored student account.');
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const deleteUserAccount = async (targetUidOrEmail: string): Promise<boolean> => {
    if (!requireMainCreator()) return false;
    const path = `users/${targetUidOrEmail}`;
    try {
      await deleteDoc(doc(db, 'users', targetUidOrEmail));
      await deleteDoc(doc(db, 'leaderboard', targetUidOrEmail)).catch(() => {});
      void writeActivityLog('admin_action', `Deleted user profile ${targetUidOrEmail}.`, targetUidOrEmail);
      showToast('Deleted student profile record.');
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const adminUpdateTransaction = async (
    txId: string,
    updates: {
      status?: string;
      borrowStatus?: BorrowLifecycleStatus;
      damageFineStatus?: CampusTransaction['damageFineStatus'];
      note?: string;
    }
  ): Promise<boolean> => {
    if (!requireMainCreator()) return false;
    const path = `transactions/${txId}`;
    try {
      await updateDoc(doc(db, 'transactions', txId), stripUndefined(updates));
      void writeActivityLog('admin_action', `Updated transaction ${txId}.`, txId);
      showToast('Transaction updated by Main Creator.');
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const adminUpdateMediation = async (
    caseId: string,
    updates: { status?: MediationCase['status']; agreedFineAmount?: number; note?: string }
  ): Promise<boolean> => {
    if (!requireMainCreator()) return false;
    const mc = mediationCases.find((m) => m.id === caseId);
    const path = `mediationCases/${caseId}`;
    try {
      const nextMsgs =
        updates.note && updates.note.trim() && mc
          ? [
              ...mc.messages,
              {
                id: makeId('mm'),
                senderEmail: user!.email.toLowerCase(),
                senderName: user!.name,
                senderRole: 'system' as const,
                text: updates.note.trim().slice(0, 500),
                timestamp: nowStamp(),
              },
            ].slice(-200)
          : undefined;
      await updateDoc(
        doc(db, 'mediationCases', caseId),
        stripUndefined({
          status: updates.status,
          agreedFineAmount: updates.agreedFineAmount,
          messages: nextMsgs,
          updatedAt: nowStamp(),
        })
      );
      showToast('Mediation case updated by Main Creator.');
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const updateAccountDetails = async (
    targetUidOrEmail: string,
    updates: Partial<{
      name: string;
      regNo: string;
      department: DepartmentCode;
      academicYear: AcademicYear;
      semester: string;
      phone: string;
      whatsapp: string;
      greenPoints: number;
      verified: boolean;
      password: string;
      bio: string;
    }>
  ): Promise<boolean> => {
    if (!requirePsgUser() || !user) return false;
    const isSelf =
      targetUidOrEmail === user.id || user.email.toLowerCase() === targetUidOrEmail.trim().toLowerCase();
    const targetDocId = isSelf ? user.id : targetUidOrEmail;

    if (!isSelf && !requireMainCreator()) {
      return false;
    }

    const cleanUpdates = stripUndefined({
      name: updates.name !== undefined ? updates.name.trim().slice(0, 120) : undefined,
      regNo: updates.regNo !== undefined ? updates.regNo.trim().slice(0, 40) : undefined,
      department: updates.department,
      academicYear: updates.academicYear,
      semester: updates.semester,
      phone: updates.phone !== undefined ? updates.phone.trim().slice(0, 24) : undefined,
      whatsapp: updates.whatsapp !== undefined ? updates.whatsapp.trim().slice(0, 24) : undefined,
      bio: updates.bio !== undefined ? updates.bio.trim().slice(0, 500) : undefined,
      ...(!isSelf
        ? {
            greenPoints: updates.greenPoints !== undefined ? Math.max(0, Number(updates.greenPoints)) : undefined,
            verified: updates.verified,
          }
        : {}),
      updatedAt: nowStamp(),
    });

    const path = `users/${targetDocId}`;
    try {
      await updateDoc(doc(db, 'users', targetDocId), cleanUpdates);
      await updateDoc(
        doc(db, 'leaderboard', targetDocId),
        stripUndefined({
          name: cleanUpdates.name,
          department: cleanUpdates.department,
          ...(!isSelf
            ? {
                greenPoints: cleanUpdates.greenPoints,
                verified: cleanUpdates.verified,
              }
            : {}),
          updatedAt: nowStamp(),
        })
      ).catch(() => {});

      if (isSelf) {
        setUser((prev) =>
          prev
            ? {
                ...prev,
                name: cleanUpdates.name ?? prev.name,
                regNo: cleanUpdates.regNo ?? prev.regNo,
                department: cleanUpdates.department ?? prev.department,
                academicYear: cleanUpdates.academicYear ?? prev.academicYear,
                semester: cleanUpdates.semester ?? prev.semester,
                phone: cleanUpdates.phone ?? prev.phone,
                whatsapp: cleanUpdates.whatsapp ?? prev.whatsapp,
                bio: cleanUpdates.bio ?? prev.bio,
              }
            : prev
        );
      }
      showToast(`Account details updated.`);
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const updateAnnouncement = async (text: string) => {
    if (!requireMainCreator()) return;
    const cleanText = text.trim().slice(0, 500);
    if (!cleanText) return;
    try {
      await setDoc(
        doc(db, 'appConfig', 'campus'),
        {
          docType: 'campus_settings',
          announcement: cleanText,
          categories,
          updatedAt: nowStamp(),
        },
        { merge: true }
      );
      setAnnouncement(cleanText);
      void writeActivityLog('admin_action', 'Updated campus announcement banner.', 'Announcement');
      showToast('Top announcement updated by Main Creator.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'appConfig/campus');
    }
  };

  const markNotificationsRead = () => {
    const unreadIds = notifications.filter((n) => n.unread).map((n) => n.id);
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
    if (user && unreadIds.length > 0) {
      unreadIds.forEach((id) => {
        void updateDoc(doc(db, 'notifications', id), { unread: false }).catch(() => {});
      });
    }
  };

  // --- Firebase Authentication Flows ---
  const registerAccount = async (
    form: RegisterInput
  ): Promise<{ ok: boolean; error?: string; alreadyExists?: boolean }> => {
    if (!isPsgCollegeEmail(form.email)) {
      return {
        ok: false,
        error: `Access restricted: only ${COLLEGE_INFO.name} (${COLLEGE_INFO.allowedEmailDomain}) emails are permitted.`,
      };
    }
    const cleanEmail = form.email.trim().toLowerCase();
    if (form.password.length < 6) {
      return { ok: false, error: 'Password must be at least 6 characters long.' };
    }

    try {
      registrationPendingRef.current = { uid: undefined };
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, form.password);
      const fbUser = cred.user;
      const createdAt = nowStamp();

      const newProfile: StudentUser = {
        id: fbUser.uid,
        name: form.name.trim().slice(0, 120),
        email: cleanEmail,
        regNo: form.regNo.trim().slice(0, 40),
        department: form.department,
        academicYear: form.academicYear,
        semester: form.semester,
        phone: form.phone.trim().slice(0, 24),
        whatsapp: (form.whatsapp || form.phone).trim().slice(0, 24),
        role: isMainCreatorEmail(cleanEmail) ? 'admin' : 'student',
        verified: false,
        greenPoints: 0,
        bio: '',
        banned: false,
      };
      registrationPendingRef.current = { uid: fbUser.uid, profile: newProfile };

      await updateProfile(fbUser, { displayName: newProfile.name }).catch(() => {});

      const userPath = `users/${fbUser.uid}`;
      try {
        await setDoc(doc(db, 'users', fbUser.uid), {
          uid: fbUser.uid,
          name: newProfile.name,
          email: cleanEmail,
          regNo: newProfile.regNo,
          phone: newProfile.phone,
          whatsapp: newProfile.whatsapp,
          department: newProfile.department,
          academicYear: newProfile.academicYear,
          semester: newProfile.semester,
          role: 'student',
          verified: false,
          greenPoints: 0,
          bio: '',
          banned: false,
          createdAt,
        });
        await setDoc(doc(db, 'leaderboard', fbUser.uid), {
          uid: fbUser.uid,
          name: newProfile.name,
          department: newProfile.department,
          greenPoints: 0,
          verified: false,
          updatedAt: createdAt,
        });
      } catch (fsErr) {
        registrationPendingRef.current = null;
        handleFirestoreError(fsErr, OperationType.CREATE, userPath);
      }

      registrationPendingRef.current = null;
      setUser(newProfile);
      setEmailVerified(Boolean(fbUser.emailVerified));
      setSessionChecked(true);
      setAuthModalOpen(false);

      if (isMainCreatorEmail(cleanEmail) && !fbUser.emailVerified) {
        void sendEmailVerification(fbUser).catch(() => {});
      }

      void writeLoginEvent('register', newProfile, 'Registered via Firebase Email/Password');
      void writeActivityLog('register', `Registered account ${cleanEmail}.`, cleanEmail, newProfile);
      void recordVisitForUser(newProfile);

      const mainCreator = isMainCreatorEmail(cleanEmail);
      showToast(
        mainCreator
          ? `Welcome Main Creator ${newProfile.name}! Verification email sent to ${cleanEmail} for Admin portal telemetry.`
          : `Account created! Welcome to RE:SOURCE PSG iTech, ${newProfile.name}.`
      );
      return { ok: true };
    } catch (err) {
      registrationPendingRef.current = null;
      const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code) : '';
      return {
        ok: false,
        alreadyExists: code === 'auth/email-already-in-use',
        error: mapFirebaseAuthError(err, 'Could not register account.'),
      };
    }
  };

  const loginWithPassword = async (
    email: string,
    password: string
  ): Promise<{ ok: boolean; error?: string; notRegistered?: boolean }> => {
    if (!isPsgCollegeEmail(email)) {
      return {
        ok: false,
        error: `Access restricted: only ${COLLEGE_INFO.name} (${COLLEGE_INFO.allowedEmailDomain}) emails are permitted.`,
      };
    }
    const cleanEmail = email.trim().toLowerCase();
    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      const fbUser = cred.user;
      const snap = await getDoc(doc(db, 'users', fbUser.uid));
      let loggedUser: StudentUser;
      if (snap.exists()) {
        const d = snap.data() as Record<string, unknown>;
        if (d.banned === true) {
          await signOut(auth);
          return {
            ok: false,
            error: `Account suspended${d.banReason ? `: ${String(d.banReason)}` : ''}.`,
          };
        }
        loggedUser = {
          id: fbUser.uid,
          name: String(d.name || fbUser.displayName || cleanEmail.split('@')[0]),
          email: cleanEmail,
          regNo: String(d.regNo || ''),
          department: (DEPARTMENTS.some((dept) => dept.code === d.department)
            ? d.department
            : 'CSE') as DepartmentCode,
          academicYear: (['1st Year', '2nd Year', '3rd Year', '4th Year'].includes(String(d.academicYear))
            ? d.academicYear
            : '2nd Year') as AcademicYear,
          semester: String(d.semester || 'Sem 4'),
          phone: String(d.phone || ''),
          whatsapp: String(d.whatsapp || d.phone || ''),
          role: isMainCreatorEmail(cleanEmail) ? 'admin' : 'student',
          verified: Boolean(d.verified),
          greenPoints: Number(d.greenPoints || 0),
          bio: typeof d.bio === 'string' ? d.bio : '',
        };
      } else {
        loggedUser = {
          id: fbUser.uid,
          name: fbUser.displayName || cleanEmail.split('@')[0],
          email: cleanEmail,
          regNo: '',
          department: 'CSE',
          academicYear: '2nd Year',
          semester: 'Sem 4',
          phone: '',
          whatsapp: '',
          role: isMainCreatorEmail(cleanEmail) ? 'admin' : 'student',
          verified: false,
          greenPoints: 0,
        };
      }

      setUser(loggedUser);
      setEmailVerified(Boolean(fbUser.emailVerified));
      setAuthModalOpen(false);
      void writeLoginEvent('login', loggedUser, 'Signed in via Firebase Email/Password');
      void writeActivityLog('login', `Signed in as ${cleanEmail}.`, cleanEmail, loggedUser);
      showToast(`Signed in as ${loggedUser.name} (${loggedUser.email}).`);
      return { ok: true };
    } catch (err) {
      const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code) : '';
      return {
        ok: false,
        notRegistered: code === 'auth/user-not-found',
        error: mapFirebaseAuthError(err, 'Sign in failed. Please check your credentials.'),
      };
    }
  };

  const requestPasswordReset = async (
    email: string
  ): Promise<{ ok: boolean; message?: string; error?: string }> => {
    if (!isPsgCollegeEmail(email)) {
      return {
        ok: false,
        error: `Please enter a valid ${COLLEGE_INFO.allowedEmailDomain} email address.`,
      };
    }
    const cleanEmail = email.trim().toLowerCase();
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      const msg = `Password reset email sent to ${cleanEmail}. Check your PSG iTech inbox (and spam folder).`;
      showToast(msg);
      return { ok: true, message: msg };
    } catch (err) {
      return {
        ok: false,
        error: mapFirebaseAuthError(err, 'Unable to send password reset email.'),
      };
    }
  };

  const resetPasswordWithCode = async (): Promise<{ ok: boolean; error?: string }> => {
    return {
      ok: false,
      error: 'Please use the Firebase password reset link sent to your @psgitech.ac.in email.',
    };
  };

  const logoutUser = async () => {
    if (user) {
      await writeLoginEvent('logout', user, 'User clicked Sign Out');
      await writeActivityLog('logout', `Signed out ${user.email}.`, user.email, user);
    }
    try {
      await signOut(auth);
    } catch {
      // Ignore signOut edge error
    }
    visitLoggedUidRef.current = null;
    setUser(null);
    setEmailVerified(false);
    showToast('Signed out. Log in with a @psgitech.ac.in account to continue.');
  };

  return (
    <AppContext.Provider
      value={{
        user,
        sessionChecked,
        emailVerified,
        resendVerificationEmail,
        reloadAuthUser,
        setUser,
        apiFetch,
        refreshState,
        isCreator,
        isMainCreator,
        publicMetrics,
        leaderboard,
        resources,
        requests,
        posts,
        categories,
        wishlist,
        recentlyViewed,
        transactions,
        negotiations,
        paymentOrders,
        mediationCases,
        messages,
        notifications,
        blockedUsers,
        announcement,
        updateAnnouncement,
        crossDepartmentMatches,
        departmentStats,
        recommendedForMyDept,
        recommendedAcrossCampus,
        toast,
        showToast,
        authModalOpen,
        setAuthModalOpen,
        toggleWishlist,
        trackView,
        recordSearchLog,
        addOrUpdateResource,
        updateResourceStatus,
        deleteResource,
        createTransaction,
        updateTransactionStatus,
        updateTransactionReturnCheck,
        chargeDamageFine,
        confirmHandover,
        rejectHandover,
        confirmReturn,
        createPaymentOrder,
        cancelPaymentOrder,
        quickCheckoutRequest,
        openQuickCheckout,
        closeQuickCheckout,
        submitNegotiation,
        respondNegotiation,
        initiateMediation,
        sendMediationMessage,
        acceptMediationFine,
        addReview,
        addRequest,
        respondToRequest,
        addPost,
        likePost,
        addComment,
        sendMessage,
        blockUser,
        addReport,
        resolveReport,
        addCategory,
        deleteCategory,
        editPost,
        deletePost,
        deleteComment,
        toggleBanUser,
        deleteUserAccount,
        adminUpdateTransaction,
        adminUpdateMediation,
        updateAccountDetails,
        markNotificationsRead,
        loggedInMembersCount: publicMetrics.onlineNowUsers ?? publicMetrics.activeLoggedInUsers,
        totalRegisteredUsers: publicMetrics.totalRegisteredUsers,
        storageStatus,
        registerAccount,
        loginWithPassword,
        requestPasswordReset,
        resetPasswordWithCode,
        logoutUser,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
