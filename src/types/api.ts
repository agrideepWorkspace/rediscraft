export type UserRole = 'CUSTOMER' | 'ADMIN';

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export interface AuthResponse {
  token?: string;
  user: UserProfile;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  active: boolean;
}

export interface EventSummary {
  id: string;
  title: string;
  slug: string;
  description: string;
  accessNotes: string;
  categoryName: string;
  categorySlug: string;
  venueId: string;
  venueName: string;
  city: string;
  address: string;
  timezone: string;
  startsAt: string;
  endsAt: string;
  status: 'DRAFT' | 'PUBLISHED' | 'CANCELLED' | 'COMPLETED';
  heroImageUrl: string;
  startingPrice: number;
  minPrice: number;
  maxPrice: number;
  currency: string;
  availableSeats: number;
  totalSeats: number;
  archivedAt?: string | null;
}

export type SeatStatus = 'AVAILABLE' | 'HELD' | 'SOLD' | 'UNAVAILABLE';

export interface SeatDto {
  seatId: string;
  eventSeatId: string;
  sectionId: string;
  sectionName: string;
  sortOrder: number;
  rowLabel: string;
  seatNumber: string;
  seatType: 'VIP' | 'STANDARD';
  price: number;
  currency: string;
  status: SeatStatus;
  holdExpiresAt: string | null;
  heldByMe: boolean;
}

export interface EventSeatsResponse {
  eventId: string;
  seats: SeatDto[];
}

export interface HoldResponse {
  holdId: string;
  eventId: string;
  seatId: string;
  expiresAt: string;
  ttlSeconds: number;
  status: 'HELD';
  eventTitle?: string;
  eventSlug?: string;
  venueName?: string;
  city?: string;
  startsAt?: string;
  timezone?: string;
  sectionName?: string;
  rowLabel?: string;
  seatNumber?: string;
  seatType?: string;
  price?: number;
  currency?: string;
}

export interface BookingItem {
  eventSeatId: string;
  seatLabel: string;
  unitPrice: number;
}

export interface BookingResponse {
  id: string;
  bookingRef: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  eventId: string;
  eventTitle: string;
  eventSlug: string;
  venueName: string;
  city: string;
  eventStartsAt: string;
  status: 'CONFIRMED' | 'CANCELLED';
  totalAmount: number;
  currency: string;
  createdAt: string;
  items: BookingItem[];
}

export interface SeatUpdateMessage {
  eventId: string;
  seatId: string;
  status: SeatStatus;
  expiresAt: string | null;
  version: number;
}

export interface AuditLog {
  id: string;
  adminEmail: string;
  action: string;
  targetType: string;
  targetId: string | null;
  metadata: Record<string, unknown>;
  ipAddress: string;
  createdAt: string;
}

export interface AdminDashboard {
  totalEvents: number;
  publishedEvents: number;
  customers: number;
  confirmedBookings: number;
  grossValue: number;
  activeHolds: number;
  apiHealth: string;
  auditLogs: AuditLog[];
}

export interface AdminVenue {
  id: string;
  name: string;
  city: string;
  address: string;
  timezone: string;
  description: string;
  sections: Array<{ id: string; venueId: string; name: string; sortOrder: number }>;
  seatCount: number;
}

export interface RedisKeyItem {
  key: string;
  type: string;
  ttlSeconds: number;
  preview: string;
}

export interface RedisOverview {
  connected: boolean;
  mode: string;
  version: string;
  uptimeSeconds: number;
  usedMemoryBytes: number;
  maxMemoryBytes: number;
  hits: number;
  misses: number;
  evictedKeys: number;
  expiredKeys: number;
  connectedClients: number;
  keys: RedisKeyItem[];
}

export interface LabKeySummary {
  key: string;
  type: string;
  ttlSeconds: number;
  preview: string;
  estimatedBytes: number;
  accessCount: number;
}

export interface LabState {
  session: {
    sessionId: string;
    namespacePrefix: string;
    maxMemoryBytes: number;
    evictionPolicy: 'noeviction' | 'allkeys-lru' | 'allkeys-lfu' | 'volatile-ttl';
    expiresAt: string;
  };
  metrics: {
    usedMemoryBytes: number;
    maxMemoryBytes: number;
    evictionPolicy: string;
    keyCount: number;
    evictedKeys: number;
    expiredKeys: number;
    configSetSupported: boolean;
    note: string;
  };
  keys: LabKeySummary[];
}

export interface LabExecuteResponse {
  allowed: boolean;
  command: string;
  result: unknown;
  error: string | null;
  latencyMs: number;
  state: LabState;
}
