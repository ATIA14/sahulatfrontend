export type UserRole = 'Customer' | 'Provider' | 'Admin';

export type BookingStatus =
  | 'Requested'
  | 'Accepted'
  | 'On the way'
  | 'In Progress'
  | 'Completed'
  | 'Cancelled';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  area: string;
  phone: string;
  walletBalance: number;
  isVerified: boolean;
  verificationStatus: 'none' | 'pending' | 'approved' | 'rejected';
  specialty: string;
  experienceYears: number;
  documentOriginalName: string;
  rejectionReason: string;
  createdAt: string;
  hasDocument?: boolean;
}

export interface ServiceItem {
  id: string;
  title: string;
  category: string;
  description: string;
  basePrice: number;
  durationMinutes: number;
  imageUrl: string;
}

export interface StatusHistoryEntry {
  id: string;
  bookingId: string;
  status: BookingStatus;
  updatedBy: string;
  updatedByName: string;
  updatedByRole: UserRole;
  timestamp: string;
  note: string;
}

export interface Booking {
  id: string;
  trackingNumber: string;
  trackingSeq: number;
  customerId: string;
  customerName?: string;
  customerPhone?: string;
  providerId: string | null;
  providerName?: string | null;
  providerVerified?: number | boolean | null;
  serviceId: string;
  category: string;
  serviceTitle: string;
  area: string;
  address: string;
  scheduledAt: string;
  notes: string;
  amount: number;
  paymentStatus: 'unpaid' | 'paid';
  status: BookingStatus;
  createdAt: string;
  updatedAt: string;
  statusHistory: StatusHistoryEntry[];
}

export interface Transaction {
  id: string;
  idempotencyKey: string;
  bookingId: string | null;
  userId: string;
  userName?: string;
  trackingNumber?: string;
  amount: number;
  type: 'payment' | 'topup';
  status: string;
  receiptNumber: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  bookingId: string | null;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface VerifiedProvider {
  id: string;
  name: string;
  area: string;
  specialty: string;
  experienceYears: number;
  isVerified: number;
  verificationStatus: string;
}

export interface AdminAnalytics {
  totals: {
    totalBookings: number;
    completedBookings: number;
    cancelledBookings: number;
    activeBookings: number;
    paidRevenue: number;
    projectedRevenue: number;
    customerCount: number;
  };
  byStatus: Array<{ status: string; count: number }>;
  byCategory: Array<{ category: string; count: number; revenue: number }>;
  byArea: Array<{ area: string; count: number; revenue: number }>;
  providerStats: {
    total: number;
    verified: number;
    pending: number;
    rejected: number;
  };
}
