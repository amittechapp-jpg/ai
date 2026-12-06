export type AppView = 'home' | 'founder' | 'driver' | 'admin';

export interface PlatformMilestones {
  districtsCovered: number;
  activeCategoriesCount: number;
  verifiedDriversCount: number;
  completedTripsCount: number;
}

export interface PlatformSettings {
  brandName: string;
  tagline: string;
  founderName: string;
  primaryPhone: string;
  whatsappPhone: string;
  contactEmail: string;
  serviceArea: string;
  announcement: string;
  heroTitle: string;
  heroSubtitle: string;
  aboutHeading: string;
  aboutBody: string;
  driverRegistrationFee: string;
  logoUrl: string;
}

export interface AmbulanceCategory {
  id: number;
  slug: string;
  name: string;
  shortCode: string;
  description: string;
  equipmentSummary: string;
  baseFareLabel: string;
  isBookable: boolean;
  isActive: boolean;
  sortOrder: number;
}

export interface BookingRecord {
  id: number;
  bookingCode: string;
  patientId: number;
  patientName: string;
  mobile: string;
  bookingMode: 'emergency' | 'scheduled';
  scheduledFor: string | null;
  houseNumber: string;
  village: string;
  district: string;
  pickupAddress: string;
  pickupLocation: string;
  latitude: string | null;
  longitude: string | null;
  destinationAddress: string;
  ambulanceType: string;
  instructions: string;
  status:
    | 'pending'
    | 'accepted'
    | 'en_route'
    | 'completed'
    | 'cancelled'
    | 'unassigned_escalated';
  assignedDriverId: number | null;
  acceptedAt: string | null;
  completedAt: string | null;
  cancelledReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DriverPaymentRecord {
  id: number;
  driverId: number;
  orderId: string;
  transactionId: string | null;
  provider: string;
  amountInr: number;
  currency: string;
  feeType: string;
  status: 'created' | 'verified' | 'failed';
  verifiedAt: string | null;
  createdAt: string;
}

export interface DriverRecord {
  id: number;
  profileId: number;
  fullName: string;
  mobile: string;
  email: string;
  houseNumber: string;
  village: string;
  district: string;
  address: string;
  vehicleNumber: string;
  ambulanceType: string;
  licenceNumber: string;
  permitDetails: string;
  fitnessDetails: string;
  insuranceDetails: string;
  profilePhotoUrl: string | null;
  vehiclePhotoUrl: string | null;
  approvalStatus:
    | 'pending_payment'
    | 'pending_review'
    | 'approved'
    | 'rejected'
    | 'suspended';
  isActive: boolean;
  isOnline: boolean;
  rejectionReason: string | null;
  approvedAt: string | null;
  createdAt: string;
  payment?: DriverPaymentRecord | null;
}

export interface DriverDocumentRecord {
  id: number;
  driverId: number;
  docType: string;
  fileName: string;
  mimeType: string;
  fileData?: string;
  verified: boolean;
  createdAt: string;
}

export interface NotificationRecord {
  id: number;
  recipientRole: string;
  recipientDriverId: number | null;
  bookingId: number | null;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  createdAt: string;
}

export interface TestimonialRecord {
  id: number;
  authorName: string;
  authorRole: string;
  district: string;
  quote: string;
  isVerified: boolean;
  isPublished: boolean;
  createdAt: string;
}

export interface AuthUser {
  profileId: number;
  uid: string;
  email: string;
  fullName: string;
  role: 'patient' | 'driver' | 'admin';
  driverId?: number;
}
