import {
  boolean,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

// 1. User profiles (patients, drivers, admins)
export const profiles = pgTable(
  'profiles',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    fullName: text('full_name').notNull(),
    email: text('email').notNull().unique(),
    phone: text('phone'),
    role: text('role').notNull().default('patient'), // 'patient' | 'driver' | 'admin'
    passwordHash: text('password_hash'),
    avatarUrl: text('avatar_url'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('profiles_role_idx').on(table.role)]
);

// 2. Patients
export const patients = pgTable(
  'patients',
  {
    id: serial('id').primaryKey(),
    profileId: integer('profile_id').references(() => profiles.id, { onDelete: 'set null' }),
    fullName: text('full_name').notNull(),
    mobile: text('mobile').notNull(),
    houseNumber: text('house_number').notNull().default(''),
    village: text('village').notNull().default(''),
    district: text('district').notNull(),
    address: text('address').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('patients_mobile_idx').on(table.mobile),
    index('patients_district_idx').on(table.district),
  ]
);

// 3. Ambulance categories & services
export const ambulanceCategories = pgTable(
  'ambulance_categories',
  {
    id: serial('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    shortCode: text('short_code').notNull(),
    description: text('description').notNull(),
    equipmentSummary: text('equipment_summary').notNull(),
    baseFareLabel: text('base_fare_label').notNull().default('Transparent District Dispatch'),
    isBookable: boolean('is_bookable').notNull().default(true),
    isActive: boolean('is_active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('ambulance_categories_active_idx').on(table.isActive)]
);

// 4. Drivers
export const drivers = pgTable(
  'drivers',
  {
    id: serial('id').primaryKey(),
    profileId: integer('profile_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    fullName: text('full_name').notNull(),
    mobile: text('mobile').notNull(),
    email: text('email').notNull().unique(),
    houseNumber: text('house_number').notNull(),
    village: text('village').notNull(),
    district: text('district').notNull(),
    address: text('address').notNull(),
    vehicleNumber: text('vehicle_number').notNull(),
    ambulanceType: text('ambulance_type').notNull(),
    licenceNumber: text('licence_number').notNull(),
    permitDetails: text('permit_details').notNull(),
    fitnessDetails: text('fitness_details').notNull(),
    insuranceDetails: text('insurance_details').notNull(),
    profilePhotoUrl: text('profile_photo_url'),
    vehiclePhotoUrl: text('vehicle_photo_url'),
    approvalStatus: text('approval_status').notNull().default('pending_payment'),
    // 'pending_payment' | 'pending_review' | 'approved' | 'rejected' | 'suspended'
    isActive: boolean('is_active').notNull().default(false),
    isOnline: boolean('is_online').notNull().default(false),
    rejectionReason: text('rejection_reason'),
    approvedAt: timestamp('approved_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('drivers_district_idx').on(table.district),
    index('drivers_ambulance_type_idx').on(table.ambulanceType),
    index('drivers_approval_status_idx').on(table.approvalStatus),
    index('drivers_online_active_idx').on(table.isOnline, table.isActive),
  ]
);

// 5. Driver Documents (private to owner driver & admin)
export const driverDocuments = pgTable(
  'driver_documents',
  {
    id: serial('id').primaryKey(),
    driverId: integer('driver_id')
      .references(() => drivers.id, { onDelete: 'cascade' })
      .notNull(),
    docType: text('doc_type').notNull(),
    // 'profile_photo' | 'vehicle_photo' | 'driving_licence' | 'vehicle_permit' | 'fitness_certificate' | 'insurance' | 'other'
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type').notNull(),
    fileData: text('file_data').notNull(),
    verified: boolean('verified').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('driver_documents_driver_idx').on(table.driverId)]
);

// 6. Driver Payments (One-time Rs 499 Registration Fee)
export const driverPayments = pgTable(
  'driver_payments',
  {
    id: serial('id').primaryKey(),
    driverId: integer('driver_id')
      .references(() => drivers.id, { onDelete: 'cascade' })
      .notNull(),
    orderId: text('order_id').notNull().unique(),
    transactionId: text('transaction_id'),
    provider: text('provider').notNull().default('sandbox'), // 'razorpay' | 'sandbox'
    amountInr: integer('amount_inr').notNull().default(499),
    currency: text('currency').notNull().default('INR'),
    feeType: text('fee_type').notNull().default('one_time_registration'),
    status: text('status').notNull().default('created'), // 'created' | 'verified' | 'failed'
    signatureToken: text('signature_token'),
    verifiedAt: timestamp('verified_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('driver_payments_driver_idx').on(table.driverId),
    index('driver_payments_status_idx').on(table.status),
  ]
);

// 7. Bookings
export const bookings = pgTable(
  'bookings',
  {
    id: serial('id').primaryKey(),
    bookingCode: text('booking_code').notNull().unique(),
    patientId: integer('patient_id')
      .references(() => patients.id, { onDelete: 'cascade' })
      .notNull(),
    patientName: text('patient_name').notNull(),
    mobile: text('mobile').notNull(),
    bookingMode: text('booking_mode').notNull().default('emergency'), // 'emergency' | 'scheduled'
    scheduledFor: text('scheduled_for'),
    houseNumber: text('house_number').notNull().default(''),
    village: text('village').notNull().default(''),
    district: text('district').notNull(),
    pickupAddress: text('pickup_address').notNull(),
    pickupLocation: text('pickup_location').notNull(),
    latitude: text('latitude'),
    longitude: text('longitude'),
    destinationAddress: text('destination_address').notNull(),
    ambulanceType: text('ambulance_type').notNull(),
    instructions: text('instructions').notNull().default(''),
    status: text('status').notNull().default('pending'),
    // 'pending' | 'accepted' | 'en_route' | 'completed' | 'cancelled' | 'unassigned_escalated'
    assignedDriverId: integer('assigned_driver_id').references(() => drivers.id, {
      onDelete: 'set null',
    }),
    acceptedAt: timestamp('accepted_at'),
    completedAt: timestamp('completed_at'),
    cancelledReason: text('cancelled_reason'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('bookings_status_idx').on(table.status),
    index('bookings_district_idx').on(table.district),
    index('bookings_ambulance_type_idx').on(table.ambulanceType),
    index('bookings_driver_idx').on(table.assignedDriverId),
  ]
);

// 8. Booking Assignments & Audit Trail
export const bookingAssignments = pgTable(
  'booking_assignments',
  {
    id: serial('id').primaryKey(),
    bookingId: integer('booking_id')
      .references(() => bookings.id, { onDelete: 'cascade' })
      .notNull(),
    driverId: integer('driver_id')
      .references(() => drivers.id, { onDelete: 'cascade' })
      .notNull(),
    action: text('action').notNull(), // 'notified' | 'accepted' | 'rejected' | 'admin_assigned' | 'completed'
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('booking_assignments_booking_idx').on(table.bookingId),
    index('booking_assignments_driver_idx').on(table.driverId),
  ]
);

// 9. Notifications
export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    recipientRole: text('recipient_role').notNull(), // 'admin' | 'driver' | 'patient'
    recipientDriverId: integer('recipient_driver_id').references(() => drivers.id, {
      onDelete: 'cascade',
    }),
    bookingId: integer('booking_id').references(() => bookings.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    message: text('message').notNull(),
    type: text('type').notNull(),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('notifications_role_idx').on(table.recipientRole),
    index('notifications_driver_idx').on(table.recipientDriverId),
  ]
);

// 10. Admin Settings (CMS & Contact Numbers)
export const adminSettings = pgTable('admin_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 11. Verified Testimonials (Only genuine published reviews)
export const testimonials = pgTable('testimonials', {
  id: serial('id').primaryKey(),
  authorName: text('author_name').notNull(),
  authorRole: text('author_role').notNull(),
  district: text('district').notNull(),
  quote: text('quote').notNull(),
  isVerified: boolean('is_verified').notNull().default(true),
  isPublished: boolean('is_published').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});
