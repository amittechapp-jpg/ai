import 'dotenv/config';
import crypto from 'crypto';
import http from 'http';
import path from 'path';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { and, desc, eq, inArray, ne, sql } from 'drizzle-orm';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import {
  adminSettings,
  ambulanceCategories,
  bookingAssignments,
  bookings,
  driverDocuments,
  driverPayments,
  drivers,
  notifications,
  patients,
  profiles,
  testimonials,
} from './src/db/schema.ts';
import { ensureSeedData } from './src/db/seed.ts';
import {
  type AuthRequest,
  hashPassword,
  optionalAuth,
  requireAdmin,
  requireAuth,
  requireDriver,
  resolveUserFromToken,
  signSessionToken,
  verifyPassword,
} from './src/middleware/auth.ts';

const PORT = 3000;

// Simple sliding-window rate limiter
const rateBuckets = new Map<string, number[]>();
function rateLimit(maxHits: number, windowMs: number) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const key = `${req.ip || 'unknown'}:${req.path}`;
    const now = Date.now();
    const hits = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (hits.length >= maxHits) {
      return res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    }
    hits.push(now);
    rateBuckets.set(key, hits);
    next();
  };
}

// WebSocket hub
interface ConnectedSocket {
  ws: WebSocket;
  role: 'admin' | 'driver' | 'patient_tracker';
  driverId?: number;
  bookingCode?: string;
}

const sockets = new Set<ConnectedSocket>();

function broadcastEvent(
  event: string,
  payload: unknown,
  filter?: (client: ConnectedSocket) => boolean
) {
  const message = JSON.stringify({ event, payload, timestamp: Date.now() });
  for (const client of sockets) {
    if (client.ws.readyState !== WebSocket.OPEN) continue;
    if (!filter || filter(client)) {
      client.ws.send(message);
    }
  }
}

function sanitizeText(val: unknown, maxLen = 500): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function validatePhone(val: string): boolean {
  const digits = val.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 13;
}

function validateDataUrl(dataUrl: string): boolean {
  return (
    /^data:(image\/(png|jpeg|jpg|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/.test(
      dataUrl
    ) && dataUrl.length <= 2_800_000
  );
}

function generateBookingCode(): string {
  const year = new Date().getFullYear();
  const suffix = crypto.randomInt(10000, 99999);
  return `J24-${year}-${suffix}`;
}

async function getSettingsMap(): Promise<Record<string, string>> {
  const rows = await db.select().from(adminSettings);
  const map: Record<string, string> = {};
  for (const row of rows) {
    map[row.key] = row.value;
  }
  return map;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10mb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    try {
      const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (reqUrl.pathname === '/ws') {
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', async (ws, req) => {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const token = reqUrl.searchParams.get('token');
    const bookingCode = reqUrl.searchParams.get('bookingCode');
    const trackingSecret = reqUrl.searchParams.get('mobile');

    let clientInfo: ConnectedSocket | null = null;

    if (token) {
      const user = await resolveUserFromToken(token);
      if (user && user.role === 'admin') {
        clientInfo = { ws, role: 'admin' };
      } else if (user && user.driverId) {
        clientInfo = { ws, role: 'driver', driverId: user.driverId };
      }
    } else if (bookingCode && trackingSecret) {
      const [bk] = await db
        .select({ bookingCode: bookings.bookingCode, mobile: bookings.mobile })
        .from(bookings)
        .where(eq(bookings.bookingCode, bookingCode));
      if (bk && bk.mobile.slice(-4) === trackingSecret.slice(-4)) {
        clientInfo = { ws, role: 'patient_tracker', bookingCode: bk.bookingCode };
      }
    }

    if (!clientInfo) {
      ws.close(4001, 'Unauthorized');
      return;
    }

    sockets.add(clientInfo);
    ws.send(JSON.stringify({ event: 'connected', payload: { role: clientInfo.role } }));

    ws.on('close', () => {
      if (clientInfo) sockets.delete(clientInfo);
    });
  });

  // =========================================================
  // PUBLIC BOOTSTRAP & SETTINGS
  // =========================================================
  app.get('/api/bootstrap', async (_req, res) => {
    try {
      await ensureSeedData();
      const [settings, categories, publishedTestimonials, verifiedDriversRes, completedTripsRes] =
        await Promise.all([
          getSettingsMap(),
          db.select().from(ambulanceCategories).orderBy(ambulanceCategories.sortOrder),
          db
            .select()
            .from(testimonials)
            .where(and(eq(testimonials.isPublished, true), eq(testimonials.isVerified, true)))
            .orderBy(desc(testimonials.createdAt)),
          db
            .select({ count: sql<number>`count(*)::int` })
            .from(drivers)
            .where(and(eq(drivers.approvalStatus, 'approved'), eq(drivers.isActive, true))),
          db
            .select({ count: sql<number>`count(*)::int` })
            .from(bookings)
            .where(eq(bookings.status, 'completed')),
        ]);

      const milestones = {
        districtsCovered: 22,
        activeCategoriesCount: categories.filter((c) => c.isActive).length,
        verifiedDriversCount: verifiedDriversRes[0]?.count ?? 0,
        completedTripsCount: completedTripsRes[0]?.count ?? 0,
      };

      res.json({ settings, categories, testimonials: publishedTestimonials, milestones });
    } catch (error) {
      console.error('Bootstrap error:', error);
      res.status(500).json({ error: 'Unable to load platform configuration' });
    }
  });

  // =========================================================
  // PATIENT BOOKING WORKFLOW
  // =========================================================
  app.post('/api/bookings', rateLimit(15, 60_000), optionalAuth, async (req: AuthRequest, res) => {
    try {
      await ensureSeedData();
      const body = req.body || {};
      const patientName = sanitizeText(body.patientName, 120);
      const mobile = sanitizeText(body.mobile, 20);
      const bookingMode = body.bookingMode === 'scheduled' ? 'scheduled' : 'emergency';
      const scheduledFor = sanitizeText(body.scheduledFor, 80) || null;
      const houseNumber = sanitizeText(body.houseNumber, 60);
      const village = sanitizeText(body.village, 120);
      const district = sanitizeText(body.district, 80);
      const pickupAddress = sanitizeText(body.pickupAddress, 300);
      const pickupLocation = sanitizeText(body.pickupLocation, 240);
      const destinationAddress = sanitizeText(body.destinationAddress, 300);
      const ambulanceType = sanitizeText(body.ambulanceType, 40).toLowerCase();
      const instructions = sanitizeText(body.instructions, 500);
      const latitude = body.latitude ? sanitizeText(String(body.latitude), 32) : null;
      const longitude = body.longitude ? sanitizeText(String(body.longitude), 32) : null;

      if (!patientName || !validatePhone(mobile) || !district || !pickupAddress || !destinationAddress || !ambulanceType) {
        return res.status(400).json({
          error: 'Please fill in patient name, valid mobile number, district, pickup address, destination, and ambulance type.',
        });
      }

      if (bookingMode === 'scheduled' && !scheduledFor) {
        return res.status(400).json({ error: 'Please select a date and time for a scheduled transfer.' });
      }

      const [category] = await db
        .select()
        .from(ambulanceCategories)
        .where(
          and(
            eq(ambulanceCategories.slug, ambulanceType),
            eq(ambulanceCategories.isActive, true),
            eq(ambulanceCategories.isBookable, true)
          )
        );

      if (!category) {
        return res.status(400).json({ error: 'Selected ambulance category is currently unavailable.' });
      }

      const bookingCode = generateBookingCode();

      const created = await db.transaction(async (tx) => {
        const [patient] = await tx
          .insert(patients)
          .values({
            profileId: req.authUser?.profileId || null,
            fullName: patientName,
            mobile,
            houseNumber,
            village,
            district,
            address: pickupAddress,
          })
          .returning();

        const [booking] = await tx
          .insert(bookings)
          .values({
            bookingCode,
            patientId: patient.id,
            patientName,
            mobile,
            bookingMode,
            scheduledFor,
            houseNumber,
            village,
            district,
            pickupAddress,
            pickupLocation: pickupLocation || `${village ? village + ', ' : ''}${district}`,
            latitude,
            longitude,
            destinationAddress,
            ambulanceType,
            instructions,
            status: 'pending',
          })
          .returning();

        // Find eligible active & online drivers
        const eligibleDrivers = await tx
          .select()
          .from(drivers)
          .where(
            and(
              eq(drivers.approvalStatus, 'approved'),
              eq(drivers.isActive, true),
              eq(drivers.isOnline, true),
              eq(drivers.ambulanceType, ambulanceType)
            )
          );

        for (const drv of eligibleDrivers) {
          await tx.insert(bookingAssignments).values({
            bookingId: booking.id,
            driverId: drv.id,
            action: 'notified',
            notes: `Dispatched to ${drv.district} unit`,
          });
          await tx.insert(notifications).values({
            recipientRole: 'driver',
            recipientDriverId: drv.id,
            bookingId: booking.id,
            title: bookingMode === 'emergency' ? 'New Emergency Booking' : 'New Scheduled Transfer',
            message: `${category.name} requested in ${district} (${pickupLocation || pickupAddress})`,
            type: 'new_booking',
          });
        }

        await tx.insert(notifications).values({
          recipientRole: 'admin',
          bookingId: booking.id,
          title: `New Booking ${bookingCode}`,
          message: `${patientName} requested ${category.name} in ${district}. ${eligibleDrivers.length} eligible online driver(s) notified.`,
          type: eligibleDrivers.length > 0 ? 'new_booking' : 'booking_escalated',
        });

        return { booking, eligibleDrivers };
      });

      const driverIds = new Set(created.eligibleDrivers.map((d) => d.id));

      broadcastEvent('booking:new', { booking: created.booking }, (client) => {
        if (client.role === 'admin') return true;
        if (client.role === 'driver' && client.driverId && driverIds.has(client.driverId)) return true;
        return false;
      });

      // If no driver accepts within 45s, escalate to admin
      setTimeout(async () => {
        try {
          const [latest] = await db
            .select()
            .from(bookings)
            .where(eq(bookings.id, created.booking.id));
          if (latest && latest.status === 'pending') {
            await db
              .update(bookings)
              .set({ status: 'unassigned_escalated', updatedAt: new Date() })
              .where(and(eq(bookings.id, latest.id), eq(bookings.status, 'pending')));

            await db.insert(notifications).values({
              recipientRole: 'admin',
              bookingId: latest.id,
              title: `Manual Dispatch Needed: ${latest.bookingCode}`,
              message: `No driver accepted ${latest.bookingCode} (${latest.district}) within 45 seconds. Please assign a driver manually.`,
              type: 'booking_escalated',
            });

            broadcastEvent(
              'booking:escalated',
              { bookingId: latest.id, bookingCode: latest.bookingCode },
              (c) => c.role === 'admin'
            );
          }
        } catch (err) {
          console.error('Escalation check failed:', err);
        }
      }, 45_000);

      res.status(201).json({
        booking: created.booking,
        notifiedDriversCount: created.eligibleDrivers.length,
      });
    } catch (error) {
      console.error('Create booking error:', error);
      res.status(500).json({ error: 'Unable to submit booking right now. Please call emergency support.' });
    }
  });

  app.get('/api/bookings/track/:bookingCode', async (req, res) => {
    try {
      const bookingCode = sanitizeText(req.params.bookingCode, 40).toUpperCase();
      const mobileLast4 = sanitizeText(String(req.query.mobile || ''), 20).slice(-4);
      if (!bookingCode || mobileLast4.length < 4) {
        return res.status(400).json({ error: 'Booking ID and mobile verification are required.' });
      }

      const [booking] = await db
        .select()
        .from(bookings)
        .where(eq(bookings.bookingCode, bookingCode));

      if (!booking || booking.mobile.slice(-4) !== mobileLast4) {
        return res.status(404).json({ error: 'Booking not found or mobile digits do not match.' });
      }

      let assignedDriver: {
        fullName: string;
        mobile: string;
        vehicleNumber: string;
        ambulanceType: string;
        district: string;
      } | null = null;

      if (booking.assignedDriverId) {
        const [drv] = await db
          .select({
            fullName: drivers.fullName,
            mobile: drivers.mobile,
            vehicleNumber: drivers.vehicleNumber,
            ambulanceType: drivers.ambulanceType,
            district: drivers.district,
          })
          .from(drivers)
          .where(eq(drivers.id, booking.assignedDriverId));
        if (drv) assignedDriver = drv;
      }

      res.json({ booking, assignedDriver });
    } catch (error) {
      console.error('Track booking error:', error);
      res.status(500).json({ error: 'Unable to fetch booking status.' });
    }
  });

  app.post('/api/testimonials', rateLimit(5, 300_000), async (req, res) => {
    try {
      const bookingCode = sanitizeText(req.body?.bookingCode, 40).toUpperCase();
      const mobile = sanitizeText(req.body?.mobile, 20);
      const authorName = sanitizeText(req.body?.authorName, 100);
      const authorRole = sanitizeText(req.body?.authorRole, 100) || 'Patient Family';
      const quote = sanitizeText(req.body?.quote, 400);

      if (!bookingCode || !validatePhone(mobile) || !authorName || quote.length < 15) {
        return res.status(400).json({
          error: 'Verified Booking ID, matching mobile number, your name, and review text (min 15 chars) are required.',
        });
      }

      const [booking] = await db
        .select()
        .from(bookings)
        .where(eq(bookings.bookingCode, bookingCode));

      if (!booking || booking.mobile.slice(-4) !== mobile.slice(-4)) {
        return res.status(403).json({
          error: 'Reviews can only be submitted with a matching verified Booking ID and mobile number.',
        });
      }

      const [created] = await db
        .insert(testimonials)
        .values({
          authorName,
          authorRole,
          district: booking.district,
          quote,
          isVerified: true,
          isPublished: false,
        })
        .returning();

      res.status(201).json({
        message: 'Thank you. Your verified review has been sent for publication review.',
        testimonialId: created.id,
      });
    } catch (error) {
      console.error('Submit testimonial error:', error);
      res.status(500).json({ error: 'Unable to save review.' });
    }
  });

  // =========================================================
  // AUTHENTICATION & DRIVER REGISTRATION
  // =========================================================
  app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = req.authUser!;
      let driver = null;
      let payment = null;
      if (user.driverId) {
        const [drv] = await db.select().from(drivers).where(eq(drivers.id, user.driverId));
        driver = drv || null;
        const [pay] = await db
          .select()
          .from(driverPayments)
          .where(eq(driverPayments.driverId, user.driverId))
          .orderBy(desc(driverPayments.createdAt));
        payment = pay || null;
      }
      res.json({ user, driver, payment });
    } catch (error) {
      console.error('Auth me error:', error);
      res.status(500).json({ error: 'Unable to fetch session profile.' });
    }
  });

  app.post('/api/auth/driver-register', rateLimit(10, 300_000), async (req, res) => {
    try {
      const body = req.body || {};
      const fullName = sanitizeText(body.fullName, 120);
      const mobile = sanitizeText(body.mobile, 20);
      const email = sanitizeText(body.email, 160).toLowerCase();
      const password = typeof body.password === 'string' ? body.password : '';
      const address = sanitizeText(body.address, 300);
      const houseNumber = sanitizeText(body.houseNumber, 60);
      const village = sanitizeText(body.village, 120);
      const district = sanitizeText(body.district, 80);
      const vehicleNumber = sanitizeText(body.vehicleNumber, 40).toUpperCase();
      const ambulanceType = sanitizeText(body.ambulanceType, 40).toLowerCase();
      const licenceNumber = sanitizeText(body.licenceNumber, 80);
      const permitDetails = sanitizeText(body.permitDetails, 120);
      const fitnessDetails = sanitizeText(body.fitnessDetails, 120);
      const insuranceDetails = sanitizeText(body.insuranceDetails, 120);

      if (
        !fullName ||
        !validatePhone(mobile) ||
        !email.includes('@') ||
        password.length < 8 ||
        !address ||
        !houseNumber ||
        !village ||
        !district ||
        !vehicleNumber ||
        !ambulanceType ||
        !licenceNumber ||
        !permitDetails ||
        !fitnessDetails ||
        !insuranceDetails
      ) {
        return res.status(400).json({
          error: 'All driver, vehicle, and document fields are required (password minimum 8 characters).',
        });
      }

      const [existingEmail] = await db
        .select({ id: profiles.id })
        .from(profiles)
        .where(eq(profiles.email, email));
      if (existingEmail) {
        return res.status(409).json({ error: 'An account with this email already exists. Please log in instead.' });
      }

      const documents: Array<{
        docType: string;
        fileName: string;
        mimeType: string;
        fileData: string;
      }> = Array.isArray(body.documents) ? body.documents : [];

      for (const doc of documents) {
        if (!doc.fileData || !validateDataUrl(doc.fileData)) {
          return res.status(400).json({
            error: `Document ${doc.fileName || doc.docType} must be a valid PNG, JPG, WebP, or PDF file under 2MB.`,
          });
        }
      }

      const profilePhotoDoc = documents.find((d) => d.docType === 'profile_photo');
      const vehiclePhotoDoc = documents.find((d) => d.docType === 'vehicle_photo');

      const passwordHash = hashPassword(password);
      const uid = `drv_${crypto.randomUUID()}`;

      const result = await db.transaction(async (tx) => {
        const [profile] = await tx
          .insert(profiles)
          .values({
            uid,
            fullName,
            email,
            phone: mobile,
            role: 'driver',
            passwordHash,
          })
          .returning();

        const [driver] = await tx
          .insert(drivers)
          .values({
            profileId: profile.id,
            fullName,
            mobile,
            email,
            houseNumber,
            village,
            district,
            address,
            vehicleNumber,
            ambulanceType,
            licenceNumber,
            permitDetails,
            fitnessDetails,
            insuranceDetails,
            profilePhotoUrl: profilePhotoDoc ? profilePhotoDoc.fileData : null,
            vehiclePhotoUrl: vehiclePhotoDoc ? vehiclePhotoDoc.fileData : null,
            approvalStatus: 'pending_review',
            isActive: false,
            isOnline: false,
          })
          .returning();

        for (const doc of documents) {
          await tx.insert(driverDocuments).values({
            driverId: driver.id,
            docType: sanitizeText(doc.docType, 40),
            fileName: sanitizeText(doc.fileName, 120),
            mimeType: sanitizeText(doc.mimeType, 60),
            fileData: doc.fileData,
            verified: false,
          });
        }

        await tx.insert(notifications).values({
          recipientRole: 'admin',
          recipientDriverId: driver.id,
          title: `New Driver Application: ${fullName}`,
          message: `${fullName} (${district} · ${vehicleNumber}) submitted road ambulance registration for document review.`,
          type: 'driver_registered',
        });

        return { profile, driver };
      });

      const token = signSessionToken({
        profileId: result.profile.id,
        uid: result.profile.uid,
        role: 'driver',
      });

      broadcastEvent(
        'driver:registered',
        { driverId: result.driver.id, fullName: result.driver.fullName },
        (c) => c.role === 'admin'
      );

      res.status(201).json({
        token,
        user: {
          profileId: result.profile.id,
          uid: result.profile.uid,
          email: result.profile.email,
          fullName: result.profile.fullName,
          role: 'driver',
          driverId: result.driver.id,
        },
        driver: result.driver,
      });
    } catch (error) {
      console.error('Driver registration error:', error);
      res.status(500).json({ error: 'Unable to complete driver registration.' });
    }
  });

  app.post('/api/auth/driver-login', rateLimit(20, 300_000), async (req, res) => {
    try {
      const identifier = sanitizeText(req.body?.identifier, 160).toLowerCase();
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!identifier || !password) {
        return res.status(400).json({ error: 'Email or mobile number and password are required.' });
      }

      const [profile] = await db
        .select()
        .from(profiles)
        .where(
          identifier.includes('@')
            ? eq(profiles.email, identifier)
            : eq(profiles.phone, identifier)
        );

      if (!profile || !profile.passwordHash || !verifyPassword(password, profile.passwordHash)) {
        return res.status(401).json({ error: 'Invalid credentials.' });
      }

      const [driver] = await db
        .select()
        .from(drivers)
        .where(eq(drivers.profileId, profile.id));

      if (!driver) {
        return res.status(403).json({ error: 'No driver profile linked to this account.' });
      }

      const token = signSessionToken({
        profileId: profile.id,
        uid: profile.uid,
        role: profile.role,
      });

      res.json({
        token,
        user: {
          profileId: profile.id,
          uid: profile.uid,
          email: profile.email,
          fullName: profile.fullName,
          role: profile.role,
          driverId: driver.id,
        },
        driver,
      });
    } catch (error) {
      console.error('Driver login error:', error);
      res.status(500).json({ error: 'Unable to sign in right now.' });
    }
  });

  app.post('/api/auth/admin-passcode', rateLimit(10, 300_000), async (req, res) => {
    try {
      const configuredPasscode = process.env.ADMIN_PASSCODE;
      if (!configuredPasscode) {
        return res.status(403).json({
          error: 'Passcode login is not enabled. Sign in with authorized Google Account (amittechapp@gmail.com).',
        });
      }
      const supplied = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
      const a = Buffer.from(supplied);
      const b = Buffer.from(configuredPasscode);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return res.status(401).json({ error: 'Invalid administrator passcode.' });
      }

      const adminEmail = 'amittechapp@gmail.com';
      const [profile] = await db
        .insert(profiles)
        .values({
          uid: 'admin_primary',
          email: adminEmail,
          fullName: 'Amit Kumar',
          role: 'admin',
        })
        .onConflictDoUpdate({
          target: profiles.email,
          set: { role: 'admin', updatedAt: new Date() },
        })
        .returning();

      const token = signSessionToken({
        profileId: profile.id,
        uid: profile.uid,
        role: 'admin',
      });

      res.json({
        token,
        user: {
          profileId: profile.id,
          uid: profile.uid,
          email: profile.email,
          fullName: profile.fullName,
          role: 'admin',
        },
      });
    } catch (error) {
      console.error('Admin passcode error:', error);
      res.status(500).json({ error: 'Unable to authenticate administrator.' });
    }
  });

  // =========================================================
  // ONE-TIME ₹499 DRIVER REGISTRATION PAYMENT VERIFICATION
  // =========================================================
  app.post('/api/payments/create-order', requireAuth, requireDriver, async (req: AuthRequest, res) => {
    try {
      const driverId = req.authUser!.driverId!;
      const [existingVerified] = await db
        .select()
        .from(driverPayments)
        .where(
          and(eq(driverPayments.driverId, driverId), eq(driverPayments.status, 'verified'))
        );

      if (existingVerified) {
        return res.status(409).json({
          error: 'One-time ₹499 registration fee has already been paid and verified for this account.',
          payment: existingVerified,
        });
      }

      const settings = await getSettingsMap();
      const feeAmountInr = Number(settings.driverRegistrationFee || '499') || 499;

      const rzpKeyId = process.env.RAZORPAY_KEY_ID;
      const rzpKeySecret = process.env.RAZORPAY_KEY_SECRET;
      const isRazorpay = Boolean(rzpKeyId && rzpKeySecret && process.env.PAYMENT_MODE === 'razorpay');

      let orderId = `LAH_ORD_${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
      let provider: 'razorpay' | 'sandbox' = 'sandbox';

      if (isRazorpay && rzpKeyId && rzpKeySecret) {
        const auth = Buffer.from(`${rzpKeyId}:${rzpKeySecret}`).toString('base64');
        const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: feeAmountInr * 100,
            currency: 'INR',
            receipt: `drv_${driverId}_${Date.now()}`,
            notes: {
              driverId: String(driverId),
              feeType: 'one_time_registration',
            },
          }),
        });
        if (!rzpRes.ok) {
          throw new Error('Failed to create Razorpay order');
        }
        const rzpData = (await rzpRes.json()) as { id: string };
        orderId = rzpData.id;
        provider = 'razorpay';
      }

      const signatureToken = crypto.randomBytes(24).toString('hex');

      const [payment] = await db
        .insert(driverPayments)
        .values({
          driverId,
          orderId,
          provider,
          amountInr: feeAmountInr,
          currency: 'INR',
          feeType: 'one_time_registration',
          status: 'created',
          signatureToken,
        })
        .returning();

      res.status(201).json({
        orderId: payment.orderId,
        amountInr: payment.amountInr,
        currency: payment.currency,
        provider: payment.provider,
        razorpayKeyId: provider === 'razorpay' ? rzpKeyId : null,
        challengeToken: provider === 'sandbox' ? signatureToken : null,
      });
    } catch (error) {
      console.error('Create payment order error:', error);
      res.status(500).json({ error: 'Unable to initialize ₹499 registration payment order.' });
    }
  });

  app.post('/api/payments/verify', requireAuth, requireDriver, async (req: AuthRequest, res) => {
    try {
      const driverId = req.authUser!.driverId!;
      const orderId = sanitizeText(req.body?.orderId, 100);
      const razorpayPaymentId = sanitizeText(req.body?.razorpayPaymentId, 100);
      const razorpaySignature = sanitizeText(req.body?.razorpaySignature, 200);
      const challengeToken = sanitizeText(req.body?.challengeToken, 100);
      const paymentMethodLabel = sanitizeText(req.body?.paymentMethod, 60) || 'UPI / Card';

      if (!orderId) {
        return res.status(400).json({ error: 'Order ID is required for server verification.' });
      }

      const [payment] = await db
        .select()
        .from(driverPayments)
        .where(and(eq(driverPayments.orderId, orderId), eq(driverPayments.driverId, driverId)));

      if (!payment) {
        return res.status(404).json({ error: 'Payment order not found.' });
      }

      if (payment.status === 'verified') {
        return res.json({ payment, message: 'Payment already verified.' });
      }

      let transactionId = '';

      if (payment.provider === 'razorpay') {
        const secret = process.env.RAZORPAY_KEY_SECRET;
        if (!secret || !razorpayPaymentId || !razorpaySignature) {
          return res.status(400).json({ error: 'Missing gateway signature parameters.' });
        }
        const expected = crypto
          .createHmac('sha256', secret)
          .update(`${payment.orderId}|${razorpayPaymentId}`)
          .digest('hex');
        const sigBuf = Buffer.from(razorpaySignature);
        const expBuf = Buffer.from(expected);
        if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
          await db
            .update(driverPayments)
            .set({ status: 'failed', updatedAt: new Date() })
            .where(eq(driverPayments.id, payment.id));
          return res.status(400).json({ error: 'Payment signature verification failed.' });
        }
        transactionId = razorpayPaymentId;
      } else {
        // Server-verified sandbox checkout: verifies server-issued challengeToken
        if (!payment.signatureToken || !challengeToken) {
          return res.status(400).json({ error: 'Missing server verification challenge token.' });
        }
        const a = Buffer.from(challengeToken);
        const b = Buffer.from(payment.signatureToken);
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
          return res.status(400).json({ error: 'Invalid server payment verification token.' });
        }
        transactionId = `TXN_SBX_${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
      }

      // IMPORTANT: Never activate driver on payment! Move status ONLY to 'pending_review'
      const updated = await db.transaction(async (tx) => {
        const [verifiedPayment] = await tx
          .update(driverPayments)
          .set({
            status: 'verified',
            transactionId,
            verifiedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(driverPayments.id, payment.id))
          .returning();

        const [updatedDriver] = await tx
          .update(drivers)
          .set({
            approvalStatus: 'pending_review',
            isActive: false,
            updatedAt: new Date(),
          })
          .where(eq(drivers.id, driverId))
          .returning();

        await tx.insert(notifications).values({
          recipientRole: 'admin',
          recipientDriverId: driverId,
          title: `₹499 Fee Verified: ${updatedDriver.fullName}`,
          message: `One-time registration fee verified (${transactionId} via ${paymentMethodLabel}). Driver documents are ready for admin review.`,
          type: 'payment_verified',
        });

        return { verifiedPayment, updatedDriver };
      });

      broadcastEvent(
        'payment:verified',
        { driverId, transactionId, fullName: updated.updatedDriver.fullName },
        (c) => c.role === 'admin'
      );

      res.json({
        payment: updated.verifiedPayment,
        driver: updated.updatedDriver,
        message: '₹499 one-time registration payment verified. Your profile is now queued for admin document approval.',
      });
    } catch (error) {
      console.error('Verify payment error:', error);
      res.status(500).json({ error: 'Server payment verification failed.' });
    }
  });

  // =========================================================
  // DRIVER DASHBOARD & REAL-TIME DISPATCH
  // =========================================================
  app.get('/api/driver/dashboard', requireAuth, requireDriver, async (req: AuthRequest, res) => {
    try {
      const driverId = req.authUser!.driverId!;
      const [driver] = await db.select().from(drivers).where(eq(drivers.id, driverId));
      if (!driver) return res.status(404).json({ error: 'Driver record not found.' });

      const [latestPayment] = await db
        .select()
        .from(driverPayments)
        .where(eq(driverPayments.driverId, driverId))
        .orderBy(desc(driverPayments.createdAt));

      const docs = await db
        .select({
          id: driverDocuments.id,
          docType: driverDocuments.docType,
          fileName: driverDocuments.fileName,
          mimeType: driverDocuments.mimeType,
          verified: driverDocuments.verified,
          createdAt: driverDocuments.createdAt,
        })
        .from(driverDocuments)
        .where(eq(driverDocuments.driverId, driverId));

      // Only approved & active drivers see incoming booking requests
      let newRequests: typeof bookings.$inferSelect[] = [];
      if (driver.approvalStatus === 'approved' && driver.isActive) {
        const rejectedAssignments = await db
          .select({ bookingId: bookingAssignments.bookingId })
          .from(bookingAssignments)
          .where(
            and(
              eq(bookingAssignments.driverId, driverId),
              eq(bookingAssignments.action, 'rejected')
            )
          );
        const rejectedIds = new Set(rejectedAssignments.map((r) => r.bookingId));

        const pendingList = await db
          .select()
          .from(bookings)
          .where(
            and(
              inArray(bookings.status, ['pending', 'unassigned_escalated']),
              eq(bookings.ambulanceType, driver.ambulanceType)
            )
          )
          .orderBy(desc(bookings.createdAt));

        newRequests = pendingList.filter((b) => !rejectedIds.has(b.id));
      }

      const myBookings = await db
        .select()
        .from(bookings)
        .where(eq(bookings.assignedDriverId, driverId))
        .orderBy(desc(bookings.createdAt));

      const driverNotifs = await db
        .select()
        .from(notifications)
        .where(eq(notifications.recipientDriverId, driverId))
        .orderBy(desc(notifications.createdAt))
        .limit(20);

      res.json({
        driver,
        payment: latestPayment || null,
        documents: docs,
        newRequests,
        myBookings,
        notifications: driverNotifs,
      });
    } catch (error) {
      console.error('Driver dashboard error:', error);
      res.status(500).json({ error: 'Unable to load driver dashboard.' });
    }
  });

  app.post('/api/driver/toggle-online', requireAuth, requireDriver, async (req: AuthRequest, res) => {
    try {
      const driverId = req.authUser!.driverId!;
      const [driver] = await db.select().from(drivers).where(eq(drivers.id, driverId));
      if (!driver || driver.approvalStatus !== 'approved' || !driver.isActive) {
        return res.status(403).json({
          error: 'Only approved and active drivers can go online to receive emergency bookings.',
        });
      }
      const nextOnline = typeof req.body?.isOnline === 'boolean' ? req.body.isOnline : !driver.isOnline;
      const [updated] = await db
        .update(drivers)
        .set({ isOnline: nextOnline, updatedAt: new Date() })
        .where(eq(drivers.id, driverId))
        .returning();

      res.json({ driver: updated });
    } catch (error) {
      console.error('Toggle online error:', error);
      res.status(500).json({ error: 'Unable to update availability.' });
    }
  });

  // ATOMIC BOOKING ACCEPTANCE
  app.post('/api/driver/bookings/:id/accept', requireAuth, requireDriver, async (req: AuthRequest, res) => {
    try {
      const driverId = req.authUser!.driverId!;
      const bookingId = Number(req.params.id);
      if (!Number.isInteger(bookingId)) {
        return res.status(400).json({ error: 'Invalid booking ID.' });
      }

      const [driver] = await db.select().from(drivers).where(eq(drivers.id, driverId));
      if (!driver || driver.approvalStatus !== 'approved' || !driver.isActive) {
        return res.status(403).json({ error: 'Your driver account must be approved and active.' });
      }

      const result = await db.transaction(async (tx) => {
        const [claimed] = await tx
          .update(bookings)
          .set({
            status: 'accepted',
            assignedDriverId: driver.id,
            acceptedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(bookings.id, bookingId),
              inArray(bookings.status, ['pending', 'unassigned_escalated'])
            )
          )
          .returning();

        if (!claimed) {
          return null;
        }

        await tx.insert(bookingAssignments).values({
          bookingId: claimed.id,
          driverId: driver.id,
          action: 'accepted',
          notes: `Accepted by ${driver.fullName} (${driver.vehicleNumber})`,
        });

        await tx.insert(notifications).values({
          recipientRole: 'admin',
          bookingId: claimed.id,
          recipientDriverId: driver.id,
          title: `Booking Accepted: ${claimed.bookingCode}`,
          message: `Driver ${driver.fullName} (${driver.vehicleNumber}) accepted ${claimed.bookingCode}.`,
          type: 'booking_accepted',
        });

        return claimed;
      });

      if (!result) {
        return res.status(409).json({
          error: 'This booking has already been accepted by another driver or cancelled.',
        });
      }

      broadcastEvent('booking:taken', {
        bookingId: result.id,
        bookingCode: result.bookingCode,
        assignedDriverId: driver.id,
        assignedDriver: {
          fullName: driver.fullName,
          mobile: driver.mobile,
          vehicleNumber: driver.vehicleNumber,
          ambulanceType: driver.ambulanceType,
          district: driver.district,
        },
      });

      res.json({ booking: result });
    } catch (error) {
      console.error('Accept booking error:', error);
      res.status(500).json({ error: 'Unable to accept booking.' });
    }
  });

  app.post('/api/driver/bookings/:id/reject', requireAuth, requireDriver, async (req: AuthRequest, res) => {
    try {
      const driverId = req.authUser!.driverId!;
      const bookingId = Number(req.params.id);
      if (!Number.isInteger(bookingId)) {
        return res.status(400).json({ error: 'Invalid booking ID.' });
      }

      const [booking] = await db.select().from(bookings).where(eq(bookings.id, bookingId));
      if (!booking) {
        return res.status(404).json({ error: 'Booking not found.' });
      }

      await db.insert(bookingAssignments).values({
        bookingId,
        driverId,
        action: 'rejected',
        notes: sanitizeText(req.body?.reason, 200) || 'Driver unavailable',
      });

      // Check if any online eligible driver has NOT rejected yet
      const onlineEligible = await db
        .select({ id: drivers.id })
        .from(drivers)
        .where(
          and(
            eq(drivers.approvalStatus, 'approved'),
            eq(drivers.isActive, true),
            eq(drivers.isOnline, true),
            eq(drivers.ambulanceType, booking.ambulanceType)
          )
        );

      const rejections = await db
        .select({ driverId: bookingAssignments.driverId })
        .from(bookingAssignments)
        .where(
          and(
            eq(bookingAssignments.bookingId, bookingId),
            eq(bookingAssignments.action, 'rejected')
          )
        );
      const rejectedSet = new Set(rejections.map((r) => r.driverId));
      const remaining = onlineEligible.filter((d) => !rejectedSet.has(d.id));

      if (remaining.length === 0 && booking.status === 'pending') {
        await db
          .update(bookings)
          .set({ status: 'unassigned_escalated', updatedAt: new Date() })
          .where(eq(bookings.id, bookingId));

        await db.insert(notifications).values({
          recipientRole: 'admin',
          bookingId,
          title: `All Drivers Rejected: ${booking.bookingCode}`,
          message: `No online ${booking.ambulanceType.toUpperCase()} drivers accepted ${booking.bookingCode} (${booking.district}). Manual assignment needed.`,
          type: 'booking_escalated',
        });

        broadcastEvent(
          'booking:escalated',
          { bookingId, bookingCode: booking.bookingCode },
          (c) => c.role === 'admin'
        );
      }

      res.json({ ok: true, remainingEligibleDrivers: remaining.length });
    } catch (error) {
      console.error('Reject booking error:', error);
      res.status(500).json({ error: 'Unable to reject booking.' });
    }
  });

  app.post('/api/driver/bookings/:id/status', requireAuth, requireDriver, async (req: AuthRequest, res) => {
    try {
      const driverId = req.authUser!.driverId!;
      const bookingId = Number(req.params.id);
      const nextStatus = sanitizeText(req.body?.status, 30);

      if (!['en_route', 'completed', 'cancelled'].includes(nextStatus)) {
        return res.status(400).json({ error: 'Invalid status transition.' });
      }

      const [existing] = await db
        .select()
        .from(bookings)
        .where(and(eq(bookings.id, bookingId), eq(bookings.assignedDriverId, driverId)));

      if (!existing) {
        return res.status(404).json({ error: 'Assigned booking not found.' });
      }

      const [updated] = await db
        .update(bookings)
        .set({
          status: nextStatus,
          completedAt: nextStatus === 'completed' ? new Date() : existing.completedAt,
          cancelledReason:
            nextStatus === 'cancelled'
              ? sanitizeText(req.body?.reason, 200) || 'Cancelled by assigned driver'
              : existing.cancelledReason,
          updatedAt: new Date(),
        })
        .where(eq(bookings.id, bookingId))
        .returning();

      await db.insert(bookingAssignments).values({
        bookingId,
        driverId,
        action: nextStatus === 'completed' ? 'completed' : nextStatus,
        notes: `Status changed to ${nextStatus}`,
      });

      broadcastEvent('booking:status', {
        bookingId: updated.id,
        bookingCode: updated.bookingCode,
        status: updated.status,
      });

      res.json({ booking: updated });
    } catch (error) {
      console.error('Driver status update error:', error);
      res.status(500).json({ error: 'Unable to update booking status.' });
    }
  });

  // =========================================================
  // ADMIN / SUPER ADMIN CONTROL PANEL
  // =========================================================
  app.get('/api/admin/overview', requireAuth, requireAdmin, async (_req, res) => {
    try {
      await ensureSeedData();
      const [
        allDrivers,
        allPayments,
        allBookings,
        allPatients,
        adminNotifications,
        settings,
        categories,
        allTestimonials,
      ] = await Promise.all([
        db.select().from(drivers).orderBy(desc(drivers.createdAt)),
        db.select().from(driverPayments).orderBy(desc(driverPayments.createdAt)),
        db.select().from(bookings).orderBy(desc(bookings.createdAt)),
        db.select({ count: sql<number>`count(*)::int` }).from(patients),
        db
          .select()
          .from(notifications)
          .where(eq(notifications.recipientRole, 'admin'))
          .orderBy(desc(notifications.createdAt))
          .limit(30),
        getSettingsMap(),
        db.select().from(ambulanceCategories).orderBy(ambulanceCategories.sortOrder),
        db.select().from(testimonials).orderBy(desc(testimonials.createdAt)),
      ]);

      const paymentByDriver = new Map<number, typeof allPayments[0]>();
      for (const p of allPayments) {
        if (!paymentByDriver.has(p.driverId)) {
          paymentByDriver.set(p.driverId, p);
        }
      }

      const driversWithPayment = allDrivers.map((d) => ({
        ...d,
        payment: paymentByDriver.get(d.id) || null,
      }));

      const stats = {
        totalPatients: allPatients[0]?.count ?? 0,
        totalDrivers: allDrivers.length,
        pendingDrivers: allDrivers.filter(
          (d) => d.approvalStatus === 'pending_review' || d.approvalStatus === 'pending_payment'
        ).length,
        approvedDrivers: allDrivers.filter((d) => d.approvalStatus === 'approved').length,
        rejectedDrivers: allDrivers.filter((d) => d.approvalStatus === 'rejected').length,
        totalBookings: allBookings.length,
        activeBookings: allBookings.filter((b) =>
          ['pending', 'accepted', 'en_route', 'unassigned_escalated'].includes(b.status)
        ).length,
        completedBookings: allBookings.filter((b) => b.status === 'completed').length,
        cancelledBookings: allBookings.filter((b) => b.status === 'cancelled').length,
        verifiedPaymentsTotalInr: allPayments
          .filter((p) => p.status === 'verified')
          .reduce((acc, p) => acc + p.amountInr, 0),
      };

      res.json({
        stats,
        drivers: driversWithPayment,
        payments: allPayments,
        bookings: allBookings,
        notifications: adminNotifications,
        settings,
        categories,
        testimonials: allTestimonials,
      });
    } catch (error) {
      console.error('Admin overview error:', error);
      res.status(500).json({ error: 'Unable to load admin dashboard.' });
    }
  });

  app.get('/api/admin/drivers/:id/documents', requireAuth, requireAdmin, async (req, res) => {
    try {
      const driverId = Number(req.params.id);
      if (!Number.isInteger(driverId)) return res.status(400).json({ error: 'Invalid driver ID.' });
      const docs = await db
        .select()
        .from(driverDocuments)
        .where(eq(driverDocuments.driverId, driverId));
      res.json({ documents: docs });
    } catch (error) {
      console.error('Admin driver docs error:', error);
      res.status(500).json({ error: 'Unable to load driver documents.' });
    }
  });

  app.post('/api/admin/drivers/:id/action', requireAuth, requireAdmin, async (req, res) => {
    try {
      const driverId = Number(req.params.id);
      const action = sanitizeText(req.body?.action, 30);
      const reason = sanitizeText(req.body?.reason, 300);

      if (!Number.isInteger(driverId)) return res.status(400).json({ error: 'Invalid driver ID.' });

      const [driver] = await db.select().from(drivers).where(eq(drivers.id, driverId));
      if (!driver) return res.status(404).json({ error: 'Driver not found.' });

      if (action === 'approve') {
        const [updated] = await db
          .update(drivers)
          .set({
            approvalStatus: 'approved',
            isActive: true,
            approvedAt: new Date(),
            rejectionReason: null,
            updatedAt: new Date(),
          })
          .where(eq(drivers.id, driverId))
          .returning();

        await db
          .update(driverDocuments)
          .set({ verified: true, updatedAt: new Date() })
          .where(eq(driverDocuments.driverId, driverId));

        await db.insert(notifications).values({
          recipientRole: 'driver',
          recipientDriverId: driverId,
          title: 'Account Approved & Activated',
          message: 'Your road ambulance documents are verified. You can now go online to accept bookings.',
          type: 'driver_approved',
        });

        broadcastEvent(
          'driver:approved',
          { driverId },
          (c) => c.role === 'driver' && c.driverId === driverId
        );

        return res.json({ driver: updated });
      }

      if (action === 'reject') {
        const [updated] = await db
          .update(drivers)
          .set({
            approvalStatus: 'rejected',
            isActive: false,
            isOnline: false,
            rejectionReason: reason || 'Documents could not be verified.',
            updatedAt: new Date(),
          })
          .where(eq(drivers.id, driverId))
          .returning();
        return res.json({ driver: updated });
      }

      if (action === 'suspend' || action === 'deactivate') {
        const [updated] = await db
          .update(drivers)
          .set({
            approvalStatus: action === 'suspend' ? 'suspended' : driver.approvalStatus,
            isActive: false,
            isOnline: false,
            rejectionReason: reason || driver.rejectionReason,
            updatedAt: new Date(),
          })
          .where(eq(drivers.id, driverId))
          .returning();
        return res.json({ driver: updated });
      }

      if (action === 'activate') {
        if (driver.approvalStatus !== 'approved' && driver.approvalStatus !== 'suspended') {
          return res.status(400).json({ error: 'Approve driver registration before activating.' });
        }
        const [updated] = await db
          .update(drivers)
          .set({
            approvalStatus: 'approved',
            isActive: true,
            updatedAt: new Date(),
          })
          .where(eq(drivers.id, driverId))
          .returning();
        return res.json({ driver: updated });
      }

      res.status(400).json({ error: 'Unsupported driver action.' });
    } catch (error) {
      console.error('Admin driver action error:', error);
      res.status(500).json({ error: 'Unable to update driver status.' });
    }
  });

  app.post('/api/admin/bookings/:id/assign', requireAuth, requireAdmin, async (req, res) => {
    try {
      const bookingId = Number(req.params.id);
      const driverId = Number(req.body?.driverId);
      if (!Number.isInteger(bookingId) || !Number.isInteger(driverId)) {
        return res.status(400).json({ error: 'Valid booking ID and driver ID are required.' });
      }

      const [driver] = await db
        .select()
        .from(drivers)
        .where(and(eq(drivers.id, driverId), eq(drivers.isActive, true)));

      if (!driver) {
        return res.status(400).json({ error: 'Selected driver is not active.' });
      }

      const [updated] = await db
        .update(bookings)
        .set({
          status: 'accepted',
          assignedDriverId: driver.id,
          acceptedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(bookings.id, bookingId))
        .returning();

      if (!updated) return res.status(404).json({ error: 'Booking not found.' });

      await db.insert(bookingAssignments).values({
        bookingId,
        driverId: driver.id,
        action: 'admin_assigned',
        notes: `Manually assigned by Admin to ${driver.fullName}`,
      });

      broadcastEvent('booking:taken', {
        bookingId: updated.id,
        bookingCode: updated.bookingCode,
        assignedDriverId: driver.id,
        assignedDriver: {
          fullName: driver.fullName,
          mobile: driver.mobile,
          vehicleNumber: driver.vehicleNumber,
          ambulanceType: driver.ambulanceType,
          district: driver.district,
        },
      });

      res.json({ booking: updated });
    } catch (error) {
      console.error('Admin assign booking error:', error);
      res.status(500).json({ error: 'Unable to assign driver.' });
    }
  });

  app.post('/api/admin/bookings/:id/cancel', requireAuth, requireAdmin, async (req, res) => {
    try {
      const bookingId = Number(req.params.id);
      const reason = sanitizeText(req.body?.reason, 200) || 'Cancelled by Admin';
      const [updated] = await db
        .update(bookings)
        .set({
          status: 'cancelled',
          cancelledReason: reason,
          updatedAt: new Date(),
        })
        .where(and(eq(bookings.id, bookingId), ne(bookings.status, 'completed')))
        .returning();

      if (!updated) return res.status(404).json({ error: 'Booking not found or already completed.' });

      broadcastEvent('booking:status', {
        bookingId: updated.id,
        bookingCode: updated.bookingCode,
        status: 'cancelled',
      });

      res.json({ booking: updated });
    } catch (error) {
      console.error('Admin cancel booking error:', error);
      res.status(500).json({ error: 'Unable to cancel booking.' });
    }
  });

  app.put('/api/admin/settings', requireAuth, requireAdmin, async (req, res) => {
    try {
      const updates = req.body?.settings;
      if (!updates || typeof updates !== 'object') {
        return res.status(400).json({ error: 'Invalid settings payload.' });
      }
      const allowedKeys = new Set([
        'brandName',
        'tagline',
        'founderName',
        'primaryPhone',
        'whatsappPhone',
        'contactEmail',
        'serviceArea',
        'announcement',
        'heroTitle',
        'heroSubtitle',
        'aboutHeading',
        'aboutBody',
        'driverRegistrationFee',
        'logoUrl',
      ]);

      for (const [key, rawVal] of Object.entries(updates)) {
        if (!allowedKeys.has(key)) continue;
        const val = sanitizeText(String(rawVal ?? ''), key === 'logoUrl' ? 400000 : 1200);
        await db
          .insert(adminSettings)
          .values({ key, value: val, updatedAt: new Date() })
          .onConflictDoUpdate({
            target: adminSettings.key,
            set: { value: val, updatedAt: new Date() },
          });
      }

      const fresh = await getSettingsMap();
      res.json({ settings: fresh });
    } catch (error) {
      console.error('Admin settings update error:', error);
      res.status(500).json({ error: 'Unable to save website settings.' });
    }
  });

  app.put('/api/admin/categories/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid category ID.' });

      const updateFields: Partial<typeof ambulanceCategories.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (typeof req.body?.isActive === 'boolean') updateFields.isActive = req.body.isActive;
      if (typeof req.body?.isBookable === 'boolean') updateFields.isBookable = req.body.isBookable;
      if (typeof req.body?.description === 'string') {
        updateFields.description = sanitizeText(req.body.description, 500);
      }
      if (typeof req.body?.name === 'string') {
        updateFields.name = sanitizeText(req.body.name, 100);
      }

      const [updated] = await db
        .update(ambulanceCategories)
        .set(updateFields)
        .where(eq(ambulanceCategories.id, id))
        .returning();

      res.json({ category: updated });
    } catch (error) {
      console.error('Admin category update error:', error);
      res.status(500).json({ error: 'Unable to update service category.' });
    }
  });

  app.post('/api/admin/testimonials/:id/toggle', requireAuth, requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const isPublished = Boolean(req.body?.isPublished);
      const [updated] = await db
        .update(testimonials)
        .set({ isPublished, updatedAt: new Date() })
        .where(eq(testimonials.id, id))
        .returning();
      res.json({ testimonial: updated });
    } catch (error) {
      console.error('Testimonial toggle error:', error);
      res.status(500).json({ error: 'Unable to update testimonial.' });
    }
  });

  app.delete('/api/admin/testimonials/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      await db.delete(testimonials).where(eq(testimonials.id, id));
      res.json({ ok: true });
    } catch (error) {
      console.error('Delete testimonial error:', error);
      res.status(500).json({ error: 'Unable to delete testimonial.' });
    }
  });

  app.get('/api/admin/export/drivers', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const allDrivers = await db.select().from(drivers).orderBy(desc(drivers.createdAt));
      const allPayments = await db.select().from(driverPayments);
      const payMap = new Map<number, typeof allPayments[0]>();
      for (const p of allPayments) {
        if (!payMap.has(p.driverId)) payMap.set(p.driverId, p);
      }

      const escapeCsv = (val: unknown) => {
        const str = String(val ?? '').replace(/"/g, '""');
        return `"${str}"`;
      };

      const header = [
        'Driver ID',
        'Full Name',
        'Mobile',
        'Email',
        'District',
        'Vehicle Number',
        'Ambulance Type',
        'Approval Status',
        'Active',
        'Fee Type',
        'Amount INR',
        'Payment Status',
        'Transaction ID',
        'Registered At',
      ].join(',');

      const lines = allDrivers.map((d) => {
        const pay = payMap.get(d.id);
        return [
          d.id,
          d.fullName,
          d.mobile,
          d.email,
          d.district,
          d.vehicleNumber,
          d.ambulanceType,
          d.approvalStatus,
          d.isActive ? 'Yes' : 'No',
          pay?.feeType || 'one_time_registration',
          pay?.amountInr || 499,
          pay?.status || 'unpaid',
          pay?.transactionId || '',
          d.createdAt.toISOString(),
        ]
          .map(escapeCsv)
          .join(',');
      });

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="jeevan24-drivers.csv"'
      );
      res.send([header, ...lines].join('\n'));
    } catch (error) {
      console.error('Export CSV error:', error);
      res.status(500).json({ error: 'Unable to export driver records.' });
    }
  });

  // =========================================================
  // VITE DEV MIDDLEWARE / PRODUCTION STATIC HOSTING
  // =========================================================
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: {
          server,
          path: '/vite-hmr',
        },
        hmr: {
          overlay: false,
        },
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`JEEVAN24 server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
