import { Router } from 'express';
import dns from 'node:dns/promises';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { requireAuth, signAuthToken } from '../middleware/auth';

const router = Router();

const BLOCKED_DISPOSABLE_DOMAINS = new Set([
  'example.com',
  'example.org',
  'example.net',
  'test.com',
  'fake.com',
  'mailinator.com',
  'tempmail.com',
  'yopmail.com',
  '10minutemail.com',
  'guerrillamail.com',
  'throwawaymail.com',
  'trashmail.com',
]);

async function isGenuineEmailDomain(email: string): Promise<boolean> {
  const domain = email.split('@')[1]?.toLowerCase();
  if (
    !domain ||
    !domain.includes('.') ||
    BLOCKED_DISPOSABLE_DOMAINS.has(domain) ||
    /\.(test|invalid|localhost|example|demo|local)$/i.test(domain)
  ) {
    return false;
  }

  try {
    const mx = await Promise.race([
      dns.resolveMx(domain),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('DNS_TIMEOUT')), 2000)),
    ]);
    if (Array.isArray(mx) && mx.length > 0) return true;
  } catch (err: unknown) {
    const code = (err as { code?: string; message?: string })?.code || (err as Error)?.message;
    // Only hard-reject when DNS explicitly says the domain does not exist
    if (code === 'ENOTFOUND' || code === 'ENODATA' || code === 'NXDOMAIN') {
      try {
        const a = await dns.resolve4(domain);
        return Array.isArray(a) && a.length > 0;
      } catch {
        return false;
      }
    }
    // If DNS is unreachable/timed out in local sandbox, allow valid non-disposable domains
    return true;
  }
  return false;
}

const signupSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
    email: z.string().trim().email('Please enter a valid email address'),
    password: z.string().min(6, 'Password must be at least 6 characters').max(100),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
    role: z.nativeEnum(Role).default(Role.TECHNICIAN),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

router.post('/signup', async (req, res) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid signup input' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const genuine = await isGenuineEmailDomain(email);
  if (!genuine) {
    res.status(400).json({
      error: 'Please use a genuine email address with an active email domain (disposable or fake domains are not allowed).',
    });
    return;
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
    return;
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  const created = await prisma.user.create({
    data: {
      name: parsed.data.name,
      email,
      passwordHash,
      role: parsed.data.role,
    },
  });

  const authUser = {
    id: created.id,
    email: created.email,
    name: created.name,
    role: created.role,
  };

  const token = signAuthToken(authUser);

  res.cookie('fm_token', token, {
    httpOnly: true,
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  res.status(201).json({ token, user: authUser });
});

router.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid credentials format' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const authUser = {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  };

  const token = signAuthToken(authUser);

  res.cookie('fm_token', token, {
    httpOnly: true,
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  res.json({ token, user: authUser });
});

router.post('/logout', (_req, res) => {
  res.clearCookie('fm_token');
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

router.get('/technicians', requireAuth, async (_req, res) => {
  const technicians = await prisma.user.findMany({
    where: { role: Role.TECHNICIAN },
    select: { id: true, name: true, email: true },
    orderBy: { name: 'asc' },
  });
  res.json({ technicians });
});

export default router;
