import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI, Type } from '@google/genai';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import {
  CATEGORIES,
  DEPARTMENTS,
  isMainCreatorEmail,
  isPsgCollegeEmail,
} from '../data/mockData.ts';
import type { StudentUser } from '../types/index.ts';
import {
  ALLOWED_PORT_CATALOG,
  TargetSecurityError,
  checkProbeRateLimit,
  deleteUserTestHistory,
  getAdminOverview,
  getDashboardSummaryForUser,
  logSecurityEvent,
  runDnsPerformance,
  runDnsResolution,
  runFirewallDiagnostic,
  saveUserTestHistory,
  updateAdminConfig,
} from './networkDiagnostics.ts';

const GEMINI_MODEL = 'gemini-4-hydrogen';

function loadFirebaseProjectId(): string {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as { projectId?: string };
      if (parsed.projectId) return parsed.projectId;
    }
  } catch {
    // Fallback to env below
  }
  return process.env.FIREBASE_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || '';
}

const FIREBASE_PROJECT_ID = loadFirebaseProjectId();

function getFirebaseAdminAuth() {
  const adminApp =
    getApps().length > 0
      ? getApp()
      : initializeApp(FIREBASE_PROJECT_ID ? { projectId: FIREBASE_PROJECT_ID } : undefined);
  return getAuth(adminApp);
}

interface AuthedRequest extends Request {
  authUser?: StudentUser;
}

function nowStamp(): string {
  return new Date().toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function parseDataUrlOrLocalAsset(
  input: string,
  baseDir: string,
  fallbackMime = 'image/jpeg'
): { data: string; mimeType: string } | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;

  const dataUrlMatch = /^data:([^;]+);base64,(.+)$/i.exec(trimmed);
  if (dataUrlMatch) {
    return {
      mimeType: dataUrlMatch[1] || fallbackMime,
      data: dataUrlMatch[2],
    };
  }

  if (!trimmed.startsWith('http') && !trimmed.startsWith('/') && trimmed.length > 100 && !trimmed.includes(' ')) {
    return { mimeType: fallbackMime, data: trimmed };
  }

  if (trimmed.startsWith('/src/') || trimmed.startsWith('/assets/')) {
    const cleanRel = trimmed.replace(/^\/+/, '');
    const candidates = [path.resolve(baseDir, cleanRel), path.resolve(baseDir, 'dist', cleanRel)];
    for (const filePath of candidates) {
      const normalized = path.resolve(filePath);
      if (
        (normalized.startsWith(baseDir + path.sep) || normalized === baseDir) &&
        fs.existsSync(normalized) &&
        fs.statSync(normalized).isFile()
      ) {
        const ext = path.extname(normalized).toLowerCase();
        const mimeType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
        return {
          mimeType,
          data: fs.readFileSync(normalized).toString('base64'),
        };
      }
    }
  }

  return null;
}

async function withGeminiRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const retryable = /429|503|500|UNAVAILABLE|RESOURCE_EXHAUSTED/i.test(msg);
      if (!retryable || attempt === maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 400 * Math.pow(2, attempt)));
    }
  }
  throw lastErr;
}

export function attachApiErrorHandler(app: express.Express) {
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      return next(err);
    }
    const status =
      typeof (err as { status?: unknown })?.status === 'number'
        ? (err as { status: number }).status
        : typeof (err as { statusCode?: unknown })?.statusCode === 'number'
        ? (err as { statusCode: number }).statusCode
        : 500;
    const msg = err instanceof Error ? err.message : 'Internal server error';
    console.error(`[RE:SOURCE] Express error on ${req.method} ${req.originalUrl}:`, msg);
    return res.status(status).json({ ok: false, error: msg });
  });
}

export interface CreateCampusAppOptions {
  attachErrorHandler?: boolean;
}

export function createCampusApp(options: CreateCampusAppOptions = {}) {
  const app = express();
  app.set('trust proxy', true);

  app.use(express.json({ limit: '16mb' }));
  app.use(express.urlencoded({ extended: true, limit: '16mb' }));

  const assetRootDir = process.cwd();

  async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
    const authHeader = req.headers.authorization || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!bearer) {
      return res.status(401).json({ ok: false, error: 'Authentication required. Please sign in with @psgitech.ac.in.' });
    }

    try {
      const decoded = await getFirebaseAdminAuth().verifyIdToken(bearer);
      const email = String(decoded.email || '').trim().toLowerCase();
      if (!email || !isPsgCollegeEmail(email)) {
        return res.status(403).json({
          ok: false,
          error: 'Access denied. Only verified @psgitech.ac.in accounts are permitted.',
        });
      }

      const rawDept = String(req.headers['x-user-dept'] || 'CSE').trim();
      const validDept = DEPARTMENTS.some((d) => d.code === rawDept)
        ? (rawDept as StudentUser['department'])
        : 'CSE';
      const rawName = String(req.headers['x-user-name'] || decoded.name || email.split('@')[0] || 'PSG iTech Student').trim();

      req.authUser = {
        id: decoded.uid,
        name: rawName.slice(0, 120),
        email,
        regNo: '',
        department: validDept,
        academicYear: '2nd Year',
        semester: 'Sem 4',
        phone: '',
        whatsapp: '',
        role: isMainCreatorEmail(email) ? 'admin' : 'student',
        verified: Boolean(decoded.email_verified),
        greenPoints: 0,
      };
      next();
    } catch {
      return res.status(401).json({ ok: false, error: 'Invalid or expired Firebase session token. Please sign in again.' });
    }
  }

  function requireNetworkAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
    void requireAuth(req, res, () => {
      if (!req.authUser || !isMainCreatorEmail(req.authUser.email)) {
        logSecurityEvent({
          userEmail: req.authUser?.email || 'unknown',
          target: req.originalUrl,
          eventType: 'UNAUTHORIZED_ADMIN',
          severity: 'HIGH',
          detail: 'Non-admin account attempted to access Main Creator network diagnostics controls.',
        });
        return res.status(403).json({ ok: false, error: 'Forbidden: Main Creator admin privileges required.' });
      }
      next();
    });
  }

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      status: 'healthy',
      authMode: 'firebase-auth',
      storage: 'firestore',
      projectId: FIREBASE_PROJECT_ID || null,
    });
  });

  // --- AI Routes (Server-side Gemini API; listings context passed by client from Firestore) ---
  app.post('/api/ai/smart-match', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const queryText = String(req.body?.query || '').trim();
      const userDept = String(req.body?.department || req.authUser?.department || 'All');
      const userYear = String(req.body?.academicYear || req.authUser?.academicYear || 'All');
      const rawResources: unknown[] = Array.isArray(req.body?.resources)
        ? (req.body.resources as unknown[])
        : [];

      if (!queryText) {
        return res.status(400).json({ ok: false, error: 'Please describe what academic or lab resource you need.' });
      }

      const availableItems = rawResources
        .filter(
          (r): r is Record<string, unknown> =>
            Boolean(r) && typeof r === 'object' && (r as { status?: unknown }).status !== 'Sold'
        )
        .slice(0, 60)
        .map((r) => ({
          id: String(r.id || ''),
          name: String(r.name || ''),
          description: String(r.description || '').slice(0, 300),
          category: String(r.category || ''),
          department: String(r.department || ''),
          academicYear: String(r.academicYear || ''),
          action: String(r.action || ''),
          price: Number(r.price || 0),
          condition: String(r.condition || ''),
          tags: Array.isArray(r.tags) ? r.tags.slice(0, 8) : [],
        }))
        .filter((r) => Boolean(r.id));

      const deptSummary = DEPARTMENTS.map((d) => `${d.code}: ${d.name}`).join('; ');
      const ai = getGeminiClient();

      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: [
            `Student Need: "${queryText}"`,
            `Student Department: ${userDept}, Academic Year: ${userYear}`,
            `PSG iTech Departments: ${deptSummary}`,
            `Available Campus Listings JSON: ${JSON.stringify(availableItems)}`,
            'Rank up to 5 best matching resource IDs from the Available Campus Listings JSON, including useful cross-department matches (e.g. ECE/EEE/RAI/ICE/CSE sensor or calculator overlap). Explain concisely why each matches and provide one practical campus tip.',
          ].join('\n\n'),
          config: {
            systemInstruction:
              'You are the AI Smart Resource Matcher for PSG iTech RE:SOURCE. Return strictly valid JSON matching the schema. Only return resourceId values that exist in the provided listings.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                summary: { type: Type.STRING },
                matches: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      resourceId: { type: Type.STRING },
                      matchScore: { type: Type.NUMBER },
                      reason: { type: Type.STRING },
                      crossDeptHighlight: { type: Type.STRING },
                    },
                    required: ['resourceId', 'matchScore', 'reason', 'crossDeptHighlight'],
                  },
                },
              },
              required: ['summary', 'matches'],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        summary?: string;
        matches?: Array<{
          resourceId: string;
          matchScore: number;
          reason: string;
          crossDeptHighlight: string;
        }>;
      };

      const validIds = new Set(availableItems.map((item) => item.id));
      const cleanMatches = (parsed.matches || []).filter((m) => validIds.has(m.resourceId));

      return res.json({
        ok: true,
        summary: parsed.summary || 'AI matched relevant resources across PSG iTech departments.',
        matches: cleanMatches,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI Smart Matching failed.';
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  app.post('/api/ai/recognize-image', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const imageInput = String(req.body?.imageBase64 || '');
      const fallbackMime = String(req.body?.mimeType || 'image/jpeg');
      const allowedCategories =
        Array.isArray(req.body?.categories) && req.body.categories.length > 0
          ? (req.body.categories as string[])
          : CATEGORIES;

      const parsedImage = parseDataUrlOrLocalAsset(imageInput, assetRootDir, fallbackMime);
      if (!parsedImage) {
        return res.status(400).json({ ok: false, error: 'Please upload a valid photo first for AI image recognition.' });
      }

      const deptCodes = DEPARTMENTS.map((d) => d.code);
      const ai = getGeminiClient();

      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: parsedImage.mimeType,
                  data: parsedImage.data,
                },
              },
              {
                text: [
                  'Identify this academic, laboratory, engineering, or campus student resource from the uploaded image.',
                  `Pick the closest category from: ${JSON.stringify(allowedCategories)}`,
                  `Pick the best matching PSG iTech department code from: ${JSON.stringify(deptCodes)}`,
                  'Estimate realistic Indian college student MRP in INR (estimatedMrp) and affordable student resale price in INR (suggestedResalePrice, around 45-60% of MRP).',
                  'Assess visible physical condition as "Like New", "Good", or "Usable" and note any visible accessories or wear.',
                ].join('\n'),
              },
            ],
          },
          config: {
            systemInstruction:
              'You are an engineering equipment & campus resource recognition specialist for PSG iTech. Return strictly valid JSON matching the schema.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                category: { type: Type.STRING },
                condition: { type: Type.STRING },
                department: { type: Type.STRING },
                description: { type: Type.STRING },
                estimatedMrp: { type: Type.NUMBER },
                suggestedResalePrice: { type: Type.NUMBER },
                detectedItems: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                conditionNotes: { type: Type.STRING },
              },
              required: [
                'name',
                'category',
                'condition',
                'department',
                'description',
                'estimatedMrp',
                'suggestedResalePrice',
                'detectedItems',
                'conditionNotes',
              ],
            },
          },
        })
      );

      const result = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
      const validCondition =
        result.condition === 'Like New' || result.condition === 'Good' || result.condition === 'Usable'
          ? result.condition
          : 'Good';
      const validCategory = allowedCategories.includes(String(result.category))
        ? String(result.category)
        : allowedCategories[0];
      const validDept = deptCodes.includes(String(result.department) as (typeof deptCodes)[number])
        ? String(result.department)
        : 'CSE';

      return res.json({
        ok: true,
        recognition: {
          name: String(result.name || 'Campus Academic Resource'),
          category: validCategory,
          condition: validCondition,
          department: validDept,
          description: String(result.description || ''),
          estimatedMrp: Math.max(50, Math.round(Number(result.estimatedMrp) || 1000)),
          suggestedResalePrice: Math.max(0, Math.round(Number(result.suggestedResalePrice) || 500)),
          detectedItems: Array.isArray(result.detectedItems) ? result.detectedItems.map(String).slice(0, 8) : [],
          conditionNotes: String(result.conditionNotes || 'Inspected from uploaded image.'),
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI Image Recognition failed.';
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  app.post('/api/ai/compare-return', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const resourceName = String(req.body?.resourceName || 'Borrowed / Rented Resource');
      const handoverNotes = String(req.body?.handoverNotes || '');
      const originalInput = String(req.body?.originalImage || '');
      const returnInput = String(req.body?.returnImage || '');

      const originalImg = parseDataUrlOrLocalAsset(originalInput, assetRootDir);
      const returnImg = parseDataUrlOrLocalAsset(returnInput, assetRootDir);

      if (!originalImg || !returnImg) {
        return res.status(400).json({
          ok: false,
          error: 'Please provide both the Seller Handover photo and the Buyer Return photo for AI verification.',
        });
      }

      const ai = getGeminiClient();

      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: {
            parts: [
              { text: `Image 1 — Seller's Original Handover Photo of "${resourceName}":` },
              {
                inlineData: {
                  mimeType: originalImg.mimeType,
                  data: originalImg.data,
                },
              },
              { text: `Image 2 — Buyer's Returned Photo of "${resourceName}":` },
              {
                inlineData: {
                  mimeType: returnImg.mimeType,
                  data: returnImg.data,
                },
              },
              {
                text: [
                  `Original handover notes: ${handoverNotes || 'Standard working campus condition.'}`,
                  'Compare Image 1 (as the seller gave it) and Image 2 (as the buyer is returning it).',
                  'Determine whether the product is being returned in the same condition as the seller gave it to the buyer, or if there are scratches, cracks, broken parts, missing components, or physical differences.',
                  'Reminder: If any damage occurred, buyer and seller contact each other directly to make deals and fines mutually between themselves; the website and creators are not responsible for disputes.',
                ].join('\n'),
              },
            ],
          },
          config: {
            systemInstruction:
              'You are an AI Return Condition Inspector for PSG iTech RE:SOURCE. Compare the seller handover photo and buyer return photo objectively and return strictly valid JSON matching the schema.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                returnedAsGiven: { type: Type.BOOLEAN },
                verdict: { type: Type.STRING },
                similarityScore: { type: Type.NUMBER },
                findings: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                summary: { type: Type.STRING },
                suggestedMutualFineRange: { type: Type.STRING },
              },
              required: [
                'returnedAsGiven',
                'verdict',
                'similarityScore',
                'findings',
                'summary',
                'suggestedMutualFineRange',
              ],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
      const returnedAsGiven = Boolean(parsed.returnedAsGiven);
      const rawVerdict = String(parsed.verdict || '');
      const verdict =
        rawVerdict === 'Matches Original Condition' ||
        rawVerdict === 'Minor Wear / Check Needed' ||
        rawVerdict === 'Damage or Missing Parts Detected'
          ? rawVerdict
          : returnedAsGiven
          ? 'Matches Original Condition'
          : 'Damage or Missing Parts Detected';

      return res.json({
        ok: true,
        report: {
          returnedAsGiven,
          verdict,
          similarityScore: Math.max(0, Math.min(100, Math.round(Number(parsed.similarityScore) || 0))),
          findings: Array.isArray(parsed.findings) ? parsed.findings.map(String).slice(0, 6) : [],
          summary: String(parsed.summary || ''),
          suggestedMutualFineRange: String(
            parsed.suggestedMutualFineRange ||
              (returnedAsGiven ? '₹0 (No damage)' : 'Mutually agreed between buyer & seller')
          ),
          checkedAt: nowStamp(),
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI Return Inspection failed.';
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  app.post('/api/ai/chat', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = req.authUser!;
      const userCtx = (req.body?.userContext || {}) as {
        name?: unknown;
        department?: unknown;
        academicYear?: unknown;
      };
      const studentName = typeof userCtx.name === 'string' && userCtx.name.trim() ? userCtx.name.trim() : user.name;
      const studentDept =
        typeof userCtx.department === 'string' && userCtx.department.trim()
          ? userCtx.department.trim()
          : user.department;
      const studentYear =
        typeof userCtx.academicYear === 'string' && userCtx.academicYear.trim()
          ? userCtx.academicYear.trim()
          : user.academicYear;

      const message = String(req.body?.message || '').trim();
      const roleId = req.body?.roleId === 'fast' ? 'fast' : 'advisor';
      const rawHistory: unknown[] = Array.isArray(req.body?.history) ? (req.body.history as unknown[]) : [];
      const rawResources: unknown[] = Array.isArray(req.body?.resources)
        ? (req.body.resources as unknown[])
        : [];

      if (!message) {
        return res.status(400).json({ ok: false, error: 'Please enter a message to send to the assistant.' });
      }

      const model = roleId === 'fast' ? 'gemini-3.1-flash-lite' : GEMINI_MODEL;

      const availableCatalog = rawResources
        .filter(
          (r): r is Record<string, unknown> =>
            Boolean(r) && typeof r === 'object' && (r as { status?: unknown }).status === 'Available'
        )
        .slice(0, 30)
        .map((r) => ({
          name: String(r.name || ''),
          category: String(r.category || ''),
          department: String(r.department || ''),
          action: String(r.action || ''),
          price: Number(r.price || 0),
          rentPeriodUnit: String(r.rentPeriodUnit || 'week'),
          condition: String(r.condition || ''),
          seller: String(r.sellerName || ''),
        }));

      const rolePersona =
        roleId === 'fast'
          ? 'You are the RE:SOURCE Fast Campus Helper for PSG Institute of Technology and Applied Research (PSG iTech). Keep answers crisp, direct, and under 120 words unless step-by-step details are requested.'
          : 'You are the RE:SOURCE Campus Resource Advisor for PSG Institute of Technology and Applied Research (PSG iTech). Give thoughtful, practical academic kit, textbook, rental, and department-matched recommendations tailored to the student.';

      const systemInstruction = [
        rolePersona,
        `Platform Policy: Exclusive to @psgitech.ac.in students across 10 departments (${DEPARTMENTS.map((d) => d.code).join(', ')}).`,
        'Payment Policy: Online payments (UPI/QR/cards) are currently disabled and coming soon. All campus purchases, rentals, and damage settlements currently use Cash on Campus Handover or Mutual Deal (Settle with Owner).',
        'Rental & Damage Policy: All rentals, borrows, returns, and any damage or missing-part fines are settled mutually and directly between the buyer/borrower and seller/owner using the Mediation Hub and Fine Calculator. Users must resolve disputes directly with each other and must NOT complain to the website or website creators.',
        'Useful Platform Pages: Marketplace (/marketplace), Upload & AI Image Recognition (/upload), Rent & Borrow + AI Return Check & Mediation Hub (/borrow), Exchange (/exchange), Donate (/donate), and Three.js 3D Kit Condition Lab (/3d-inspector).',
        `Current Signed-In Student: Name=${studentName}, Department=${studentDept}, Year=${studentYear}.`,
        `Live Available Campus Listings (${availableCatalog.length} shown): ${JSON.stringify(availableCatalog)}`,
        'Be honest: only recommend items that exist in the live catalog above when quoting exact prices or sellers, and clearly distinguish general advice from live catalog items.',
      ].join('\n\n');

      const sanitizedHistory: Array<{ role: 'user' | 'model'; text: string }> = rawHistory.filter(
        (entry: unknown): entry is { role: 'user' | 'model'; text: string } =>
          Boolean(entry) &&
          typeof entry === 'object' &&
          ((entry as { role?: unknown }).role === 'user' || (entry as { role?: unknown }).role === 'model') &&
          typeof (entry as { text?: unknown }).text === 'string' &&
          (entry as { text: string }).text.trim().length > 0
      );

      const mappedHistory = sanitizedHistory.slice(-16).map((entry) => ({
        role: entry.role,
        parts: [{ text: entry.text.trim() }],
      }));

      const ai = getGeminiClient();
      const response = await withGeminiRetry(async () => {
        const chat = ai.chats.create({
          model,
          history: mappedHistory,
          config: {
            systemInstruction,
          },
        });
        return chat.sendMessage({ message });
      });

      const reply = (response.text ?? '').trim();
      if (!reply) {
        return res.status(502).json({ ok: false, error: 'Gemini returned an empty reply. Please try again.' });
      }

      return res.json({
        ok: true,
        reply,
        model,
        roleId,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI Chat failed.';
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  // --- Network Security & Diagnostics Module ---
  app.get('/api/network/summary', requireAuth, (req: AuthedRequest, res) => {
    try {
      const summary = getDashboardSummaryForUser(req.authUser!);
      return res.json({ ok: true, summary, portCatalog: ALLOWED_PORT_CATALOG });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load network diagnostics summary.';
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  app.post('/api/network/firewall-test', requireAuth, async (req: AuthedRequest, res) => {
    const target = String(req.body?.target || '').trim();
    const user = req.authUser!;
    const rl = checkProbeRateLimit(user.email, target);
    if (!rl.allowed) {
      return res.status(429).json({
        ok: false,
        error: `Rate limit exceeded. Please wait ${rl.retryAfterSec || 15}s before running another diagnostic probe.`,
      });
    }
    try {
      const ports = Array.isArray(req.body?.ports) ? req.body.ports.map((p: unknown) => Number(p)) : undefined;
      const result = await runFirewallDiagnostic({ target, ports, user });
      return res.json({ ok: true, result, summary: getDashboardSummaryForUser(user) });
    } catch (err) {
      if (err instanceof TargetSecurityError) {
        logSecurityEvent({
          userEmail: user.email,
          target,
          eventType: err.code,
          severity: err.code === 'SSRF_BLOCKED' ? 'HIGH' : 'MEDIUM',
          detail: err.message,
        });
        return res.status(400).json({ ok: false, error: err.message, code: err.code });
      }
      const msg = err instanceof Error ? err.message : 'Firewall diagnostic probe failed.';
      return res.status(400).json({ ok: false, error: msg });
    }
  });

  app.post('/api/network/dns-lookup', requireAuth, async (req: AuthedRequest, res) => {
    const domain = String(req.body?.domain || '').trim();
    const user = req.authUser!;
    const rl = checkProbeRateLimit(user.email, domain);
    if (!rl.allowed) {
      return res.status(429).json({
        ok: false,
        error: `Rate limit exceeded. Please wait ${rl.retryAfterSec || 15}s before running another lookup.`,
      });
    }
    try {
      const recordTypes = Array.isArray(req.body?.recordTypes) ? req.body.recordTypes : undefined;
      const resolver =
        req.body?.resolver === 'google' || req.body?.resolver === 'quad9' ? req.body.resolver : 'cloudflare';
      const result = await runDnsResolution({ domain, recordTypes, resolver, user });
      return res.json({ ok: true, result, summary: getDashboardSummaryForUser(user) });
    } catch (err) {
      if (err instanceof TargetSecurityError) {
        logSecurityEvent({
          userEmail: user.email,
          target: domain,
          eventType: err.code,
          severity: err.code === 'SSRF_BLOCKED' ? 'HIGH' : 'MEDIUM',
          detail: err.message,
        });
        return res.status(400).json({ ok: false, error: err.message, code: err.code });
      }
      const msg = err instanceof Error ? err.message : 'DNS resolution lookup failed.';
      return res.status(400).json({ ok: false, error: msg });
    }
  });

  app.post('/api/network/dns-performance', requireAuth, async (req: AuthedRequest, res) => {
    const domain = String(req.body?.domain || '').trim();
    const user = req.authUser!;
    const rl = checkProbeRateLimit(user.email, domain);
    if (!rl.allowed) {
      return res.status(429).json({
        ok: false,
        error: `Rate limit exceeded. Please wait ${rl.retryAfterSec || 15}s before running another benchmark.`,
      });
    }
    try {
      const recordType = typeof req.body?.recordType === 'string' ? req.body.recordType : 'A';
      const result = await runDnsPerformance({
        domain,
        recordType: recordType as Parameters<typeof runDnsPerformance>[0]['recordType'],
        user,
      });
      return res.json({ ok: true, result, summary: getDashboardSummaryForUser(user) });
    } catch (err) {
      if (err instanceof TargetSecurityError) {
        logSecurityEvent({
          userEmail: user.email,
          target: domain,
          eventType: err.code,
          severity: err.code === 'SSRF_BLOCKED' ? 'HIGH' : 'MEDIUM',
          detail: err.message,
        });
        return res.status(400).json({ ok: false, error: err.message, code: err.code });
      }
      const msg = err instanceof Error ? err.message : 'DNS performance benchmark failed.';
      return res.status(400).json({ ok: false, error: msg });
    }
  });

  app.post('/api/network/history', requireAuth, (req: AuthedRequest, res) => {
    try {
      const user = req.authUser!;
      const body = req.body || {};
      const kind = body.kind;
      if (kind !== 'firewall' && kind !== 'dns' && kind !== 'dns-performance') {
        return res.status(400).json({ ok: false, error: 'Invalid test history kind.' });
      }
      if (!body.payload || typeof body.payload !== 'object') {
        return res.status(400).json({ ok: false, error: 'Missing test result payload.' });
      }
      const saved = saveUserTestHistory({
        user,
        kind,
        target: String(body.target || ''),
        overallStatus: body.overallStatus || 'PASS',
        summaryMetric: String(body.summaryMetric || ''),
        latencyMs: typeof body.latencyMs === 'number' ? body.latencyMs : null,
        payload: body.payload,
      });
      return res.json({ ok: true, saved, summary: getDashboardSummaryForUser(user) });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save test history.';
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  app.delete('/api/network/history/:id', requireAuth, (req: AuthedRequest, res) => {
    try {
      const user = req.authUser!;
      const isAdmin = isMainCreatorEmail(user.email);
      const removed = deleteUserTestHistory(String(req.params.id || ''), user, isAdmin);
      if (!removed) {
        return res.status(404).json({ ok: false, error: 'History item not found or unauthorized.' });
      }
      return res.json({ ok: true, summary: getDashboardSummaryForUser(user) });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to delete history item.';
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  app.get('/api/network/admin/overview', requireNetworkAdmin, (_req: AuthedRequest, res) => {
    try {
      return res.json({ ok: true, overview: getAdminOverview(), portCatalog: ALLOWED_PORT_CATALOG });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load network admin overview.';
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  app.patch('/api/network/admin/config', requireNetworkAdmin, (req: AuthedRequest, res) => {
    try {
      const config = updateAdminConfig(req.body || {});
      return res.json({ ok: true, config, overview: getAdminOverview() });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update network diagnostics config.';
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ ok: false, error: 'API endpoint not found.' });
  });

  if (options.attachErrorHandler !== false) {
    attachApiErrorHandler(app);
  }

  return app;
}
