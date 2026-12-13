export type DepartmentCode =
  | 'CE'
  | 'ME'
  | 'CSE'
  | 'ECE'
  | 'EEE'
  | 'AI & DS'
  | 'RAI'
  | 'B.Design'
  | 'VLSI'
  | 'ICE';

export type AcademicYear = '1st Year' | '2nd Year' | '3rd Year' | '4th Year';

export type ResourceAction = 'Sell' | 'Rent' | 'Donate' | 'Borrow' | 'Exchange';

export type ResourceCondition = 'Like New' | 'Good' | 'Usable';

export type ResourceStatus = 'Available' | 'Reserved' | 'Rented' | 'Sold' | 'Paused' | 'Completed';

export type HandoverLifecycleStatus =
  | 'Pending Handover'
  | 'Rented'
  | 'Completed'
  | 'Returned'
  | 'Cancelled';

export type BorrowLifecycleStatus = 'Available' | 'Requested' | 'Borrowed' | 'Returned';

export type PaymentMethod =
  | 'Cash on Campus Handover'
  | 'Mutual Deal (Settle with Owner)';

export interface DepartmentInfo {
  code: DepartmentCode;
  name: string;
  shortDesc: string;
  accent: string;
  suggestions: string[];
  announcement: string;
}

export interface StudentUser {
  id: string;
  name: string;
  email: string;
  regNo: string;
  phone?: string;
  whatsapp?: string;
  department: DepartmentCode;
  academicYear: AcademicYear;
  semester: string;
  role: 'student' | 'admin';
  verified: boolean;
  greenPoints: number;
  bio?: string;
  banned?: boolean;
  banReason?: string;
}

export interface RegisteredAccount extends StudentUser {
  password?: string;
  passwordHash?: string;
  phone: string;
  whatsapp: string;
  createdAt: string;
}

export interface ResourceReview {
  id: string;
  author: string;
  department: DepartmentCode;
  rating: number;
  text: string;
  date: string;
}

export interface ResourceItem {
  id: string;
  name: string;
  description: string;
  category: string;
  images: string[];
  videos?: string[];
  originalPrice: number;
  price: number; // Selling price (for Sell) or weekly/monthly rent rate (for Rent)
  negotiable?: boolean;
  rentPeriodUnit?: 'week' | 'month';
  rentMaxDuration?: string;
  damageFineAmount?: number;
  damageFinePolicy?: string;
  deposit?: number;
  borrowDuration?: string;
  borrowConditions?: string;
  availabilityWindow?: string;
  exchangeFor?: string;
  condition: ResourceCondition;
  department: DepartmentCode;
  academicYear: AcademicYear;
  semester: string;
  quantity: number;
  action: ResourceAction;
  sellerId: string;
  sellerName: string;
  sellerEmail?: string;
  sellerPhone?: string;
  sellerWhatsapp?: string;
  sellerRating: number;
  verified: boolean;
  status: ResourceStatus;
  reservedByEmail?: string;
  reservedByName?: string;
  reservedAtMs?: number;
  reservedTxId?: string;
  reservedOrderId?: string;
  rentedDueAtMs?: number;
  views: number;
  createdAt: string;
  tags: string[];
  reviews?: ResourceReview[];
}

export interface NegotiationHistoryEntry {
  id: string;
  actorRole: 'buyer' | 'seller';
  actorName: string;
  action: 'Offer' | 'Counter' | 'Accepted' | 'Declined' | 'Purchased';
  price?: number;
  message?: string;
  timestamp: string;
}

export interface NegotiationOffer {
  id: string;
  resourceId: string;
  resourceName: string;
  listedPrice: number;
  offeredPrice: number;
  buyerId?: string;
  buyerName: string;
  buyerEmail?: string;
  buyerPhone?: string;
  buyerWhatsapp?: string;
  buyerDept: DepartmentCode;
  sellerId?: string;
  sellerName: string;
  sellerEmail?: string;
  sellerPhone?: string;
  sellerWhatsapp?: string;
  sellerDept: DepartmentCode;
  message: string;
  status: 'Pending' | 'Accepted' | 'Countered' | 'Declined';
  counterPrice?: number;
  agreedPrice?: number;
  lastActorRole?: 'buyer' | 'seller';
  purchasedTxId?: string;
  history?: NegotiationHistoryEntry[];
  date: string;
}

export interface ResourceRequest {
  id: string;
  title: string;
  description: string;
  category: string;
  department: DepartmentCode;
  academicYear: AcademicYear;
  budget: number;
  condition: string;
  urgency: 'Urgent' | 'Medium' | 'Normal';
  requesterName: string;
  createdAt: string;
  responses: number;
}

export interface StarterPack {
  id: string;
  name: string;
  department: DepartmentCode;
  semester: string;
  items: string[];
  mrp: number;
  price: number;
  savings: number;
}

export interface SeniorMentor {
  id: string;
  name: string;
  department: DepartmentCode;
  year: AcademicYear;
  greenPoints: number;
  itemsShared: number;
  advice: string;
}

export interface CommunityComment {
  id: string;
  author: string;
  authorEmail?: string;
  text: string;
}

export interface CommunityPost {
  id: string;
  author: string;
  authorEmail?: string;
  department: DepartmentCode;
  channel: string;
  type: string;
  title: string;
  body: string;
  likes: number;
  comments: CommunityComment[];
  createdAt: string;
}

export type PaymentGatewayStatus = 'Campus Handover' | 'Cancelled';

export type SettlementMode = 'campus_handover';

export type SettlementStatus = 'Campus Handover' | 'Cancelled';

export interface PaymentOrder {
  id: string;
  gateway: 'campus_handover';
  actionType: 'Purchase' | 'Rent' | 'Fine';
  resourceId: string;
  resourceName: string;
  negotiationId?: string;
  fineTxId?: string;
  buyerId: string;
  buyerEmail: string;
  buyerName: string;
  sellerId: string;
  sellerEmail?: string;
  sellerName: string;
  listedPriceInr?: number;
  amountInr: number;
  amountPaise: number;
  paymentMethod: PaymentMethod;
  status: PaymentGatewayStatus;
  settlementSellerId?: string;
  settlementSellerName?: string;
  settlementSellerEmail?: string;
  settlementMode?: SettlementMode;
  settlementStatus?: SettlementStatus;
  settlementNote?: string;
  failureReason?: string;
  rentDuration?: string;
  rentalDays?: number;
  rentReturnDate?: string;
  rentMutualNote?: string;
  buyerPhone?: string;
  buyerWhatsapp?: string;
  createdAt: string;
  expiresAt: number;
  paidAt?: string;
  transactionId?: string;
}

export interface CampusTransaction {
  id: string;
  type: 'Purchase' | 'Rent' | 'Donate' | 'Borrow' | 'Exchange';
  resourceId: string;
  resourceName: string;
  fromDept: DepartmentCode;
  toDept: DepartmentCode;
  counterpartName: string;
  buyerId?: string;
  buyerName?: string;
  buyerEmail?: string;
  buyerPhone?: string;
  buyerWhatsapp?: string;
  sellerId?: string;
  sellerName?: string;
  sellerEmail?: string;
  sellerPhone?: string;
  sellerWhatsapp?: string;
  paymentMethod?: PaymentMethod;
  paymentReference?: string;
  paymentOrderId?: string;
  paymentStatus?: PaymentGatewayStatus;
  settlementSellerId?: string;
  settlementSellerName?: string;
  settlementSellerEmail?: string;
  settlementMode?: SettlementMode;
  settlementStatus?: SettlementStatus;
  settlementNote?: string;
  negotiationId?: string;
  status: string;
  handoverStatus?: HandoverLifecycleStatus;
  borrowStatus?: BorrowLifecycleStatus;
  rentDuration?: string;
  rentalDays?: number;
  rentalStartMs?: number;
  rentalDueAtMs?: number;
  returnDate?: string;
  createdAtMs?: number;
  reminder48hSent?: boolean;
  alert24hSent?: boolean;
  alert2hSent?: boolean;
  alertOverdueSent?: boolean;
  damageReported?: boolean;
  damageNote?: string;
  damageFineAmount?: number;
  damageFineStatus?: 'None' | 'Fine Charged' | 'Paid by Buyer';
  damageFinePaymentMethod?: PaymentMethod;
  damageFinePaymentRef?: string;
  handoverPhoto?: string;
  returnPhoto?: string;
  aiReturnCheck?: AiReturnCheckResult;
  counterOffer?: string;
  note?: string;
  date: string;
  amount: number;
}

export interface MediationMessage {
  id: string;
  senderEmail: string;
  senderName: string;
  senderRole: 'buyer' | 'seller' | 'system';
  text: string;
  suggestedFineAmount?: number;
  timestamp: string;
}

export interface MediationCase {
  id: string;
  transactionId: string;
  resourceId: string;
  resourceName: string;
  resourceCategory: string;
  initialValue: number;
  buyerId?: string;
  buyerEmail: string;
  buyerName: string;
  sellerId?: string;
  sellerEmail: string;
  sellerName: string;
  status: 'Open' | 'Proposed' | 'Agreed' | 'Paid';
  proposedFineAmount?: number;
  proposedByEmail?: string;
  agreedFineAmount?: number;
  messages: MediationMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface AiReturnCheckResult {
  returnedAsGiven: boolean;
  verdict: 'Matches Original Condition' | 'Minor Wear / Check Needed' | 'Damage or Missing Parts Detected';
  similarityScore: number;
  findings: string[];
  summary: string;
  suggestedMutualFineRange: string;
  checkedAt: string;
}

export interface AiImageRecognitionResult {
  name: string;
  category: string;
  condition: ResourceCondition;
  department: DepartmentCode;
  description: string;
  estimatedMrp: number;
  suggestedResalePrice: number;
  detectedItems: string[];
  conditionNotes: string;
}

export interface AiSmartMatchItem {
  resourceId: string;
  matchScore: number;
  reason: string;
  crossDeptHighlight: string;
}

export interface VisitorLog {
  email: string;
  name: string;
  department: DepartmentCode;
  phone?: string;
  whatsapp?: string;
  visitCount: number;
  lastVisitedAt: string;
}

export interface ActiveSessionInfo {
  sessionId: string;
  userId: string;
  email: string;
  name: string;
  department: DepartmentCode;
  role: 'student' | 'admin';
  loginAt: string;
  lastActiveAt: number;
  lastHeartbeatAt?: number;
  deviceLabel?: string;
  ip?: string;
}

export interface LoginEvent {
  id: string;
  email: string;
  name: string;
  department: DepartmentCode;
  event: 'register' | 'login' | 'failed_login' | 'logout' | 'expired';
  timestamp: string;
  deviceLabel?: string;
  ip?: string;
  detail?: string;
}

export type ActivityActionType =
  | 'login'
  | 'logout'
  | 'failed_login'
  | 'register'
  | 'session_expired'
  | 'resource_added'
  | 'resource_edited'
  | 'resource_deleted'
  | 'borrow_request'
  | 'payment'
  | 'negotiation'
  | 'mediation_message'
  | 'post'
  | 'comment'
  | 'report'
  | 'search'
  | 'admin_action'
  | 'network_diagnostic';

export interface SiteActivityEvent {
  id: string;
  action: ActivityActionType;
  actorEmail: string;
  actorName: string;
  actorDept?: DepartmentCode | string;
  target?: string;
  detail: string;
  timestamp: string;
  createdAtMs: number;
  ip?: string;
  deviceLabel?: string;
}

export interface PublicMetrics {
  totalRegisteredUsers: number;
  activeLoggedInUsers: number;
  onlineNowUsers: number;
  signedInTodayUsers: number;
  totalActiveSessions: number;
  totalListings: number;
  totalOrders: number;
  onlineUsers?: Array<{
    email: string;
    name: string;
    department: DepartmentCode;
    lastHeartbeatAt: number;
  }>;
}

export interface LeaderboardEntry {
  id: string;
  name: string;
  email: string;
  department: DepartmentCode;
  greenPoints: number;
  verified: boolean;
}

export interface SearchLog {
  id: string;
  userName: string;
  userEmail: string;
  query: string;
  department?: string;
  category?: string;
  timestamp: string;
}

export interface DirectMessage {
  id: string;
  withName: string;
  text: string;
  sender: 'me' | 'them';
  time: string;
}

export interface AppNotification {
  id: string;
  recipientEmail?: string;
  text: string;
  unread: boolean;
  time: string;
}

export interface ModerationReport {
  id: string;
  target: string;
  reason: string;
  status: 'Open' | 'Resolved';
}

export interface CrossDeptMatch {
  id: string;
  request: ResourceRequest;
  resource: ResourceItem;
  summary: string;
}

export interface PaymentCheckoutRequest {
  actionType: 'Purchase' | 'Rent' | 'Fine';
  resourceId: string;
  resourceName: string;
  sellerName?: string;
  sellerEmail?: string;
  sellerDepartment?: DepartmentCode;
  listedPriceInr?: number;
  amountInr: number;
  paymentMethod: PaymentMethod;
  negotiationId?: string;
  fineTxId?: string;
  rentWeeks?: number;
  rentalDays?: number;
  rentReturnDate?: string;
  rentMutualNote?: string;
  buyerPhone?: string;
  buyerWhatsapp?: string;
}

