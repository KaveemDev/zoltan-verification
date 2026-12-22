import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { PDFDocument } from 'pdf-lib';
import type {
  AgreementDetail,
  AgreementDraft,
  AgreementListItem,
  CreateAgreement,
  CreateSatisfactionLetter,
  DocumentType,
  FollowUpLetterSummary,
  ListAgreementsQuery,
  Paginated,
} from '../shared/index.js';
import { formatPackageLabel, listAgreementsQuery } from '../shared/index.js';
import { prisma } from '../db.js';
import { env } from '../env.js';
import { HttpError } from '../errors.js';
import { generateToken, sha256Hex } from '../lib/crypto.js';
import { logger } from '../logger.js';
import { signedAgreementEmail, signingLinkEmail } from '../messaging/emails.js';
import { getEmail } from '../messaging/index.js';
import { appendAuditEvent, type RequestContext } from './audit.service.js';
import { fillTemplate } from './pdf.service.js';
import { keys, putObject } from './storage.service.js';

const istDate = (d: Date) =>
  new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'long' }).format(d);

/** Placeholders createAgreement fills in. Keep in sync with the vars passed to fillTemplate below. */
export const TEMPLATE_PLACEHOLDERS = [
  'businessName',
  'customerName',
  'customerPhone',
  'customerEmail',
  'passportNumber',
  'place',
  'packageType',
  'destination',
  'price',
  'currency',
  'notes',
  'agreementId',
  'date',
  'issuedBy',
];

const istDateTime = (d: Date) =>
  new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(d) + ' IST';

export const signingLink = (token: string) => `${env.WEB_URL}/sign/${token}`;
export const signedCopyLink = (token: string) => `${env.WEB_URL}/signed/${token}`;

const listSelect = {
  id: true,
  documentType: true,
  parentAgreementId: true,
  customerName: true,
  customerPhone: true,
  packageType: true,
  customService: true,
  destination: true,
  status: true,
  createdAt: true,
  tokenExpiresAt: true,
  signedCopySentAt: true,
  signedCopyOpenedAt: true,
} satisfies Prisma.AgreementSelect;

type ListRow = Omit<
  Prisma.AgreementGetPayload<{ select: typeof listSelect }>,
  'documentType' | 'parentAgreementId'
> & {
  documentType?: DocumentType;
  parentAgreementId?: string | null;
};

// Explicit fields, never a spread: callers pass full rows that hold the token hash and storage keys.
const toListItem = (a: ListRow): AgreementListItem => ({
  id: a.id,
  documentType: a.documentType ?? 'AGREEMENT',
  parentAgreementId: a.parentAgreementId ?? null,
  customerName: a.customerName,
  customerPhone: a.customerPhone,
  packageType: a.packageType,
  customService: a.customService ?? null,
  destination: a.destination,
  status: a.status,
  createdAt: a.createdAt.toISOString(),
  tokenExpiresAt: a.tokenExpiresAt?.toISOString() ?? null,
  signedCopySentAt: a.signedCopySentAt?.toISOString() ?? null,
  signedCopyOpenedAt: a.signedCopyOpenedAt?.toISOString() ?? null,
});

const toFollowUpSummary = (a: {
  id: string;
  status: AgreementListItem['status'];
  createdAt: Date;
  signedAt: Date | null;
  passportNumber?: string | null;
  place?: string | null;
}): FollowUpLetterSummary => ({
  id: a.id,
  status: a.status,
  createdAt: a.createdAt.toISOString(),
  signedAt: a.signedAt?.toISOString() ?? null,
  passportNumber: a.passportNumber ?? null,
  place: a.place ?? null,
});

/**
 * Renders and stores the unsigned PDF, creates the agreement with a hashed signing token,
 * then sends the link. A failed send leaves the agreement in DRAFT so staff can resend.
 */
/**
 * Step 1 of 2: saves the agreement as a DRAFT and returns its filled-in HTML. The staff member's
 * browser turns that into the PDF and uploads it with attachOriginalPdf, which issues and emails
 * the signing link. Nothing reaches the customer until the PDF is stored.
 */
export async function createAgreement(
  input: CreateAgreement,
  userId: string,
): Promise<AgreementDraft> {
  const template = await prisma.agreementTemplate.findFirst({
    where: { id: input.templateId, active: true },
  });
  if (!template) throw new HttpError(400, 'Template not found or inactive', 'TEMPLATE_NOT_FOUND');
  if (template.documentType === 'SATISFACTION_LETTER') {
    throw new HttpError(
      400,
      'Choose a Visa/Travel Agreement template for a new agreement.',
      'TEMPLATE_TYPE_MISMATCH',
    );
  }

  const id = randomUUID();
  const now = new Date();
  const customService = input.packageType === 'OTHER' ? input.customService!.trim() : null;
  const html = fillTemplate(template.bodyHtml, {
    businessName: env.BUSINESS_NAME,
    customerName: input.customerName,
    customerPhone: input.customerPhone,
    customerEmail: input.customerEmail ?? '',
    packageType: formatPackageLabel(input.packageType, customService, 'title'),
    destination: input.destination,
    price: input.price.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }),
    currency: input.currency,
    notes: input.notes || 'None',
    agreementId: id,
    date: istDate(now),
    // The staff member creating it is the "Zoltan Travel-Visas Representative" on the agreement.
    issuedBy:
      (await prisma.user.findUnique({ where: { id: userId }, select: { name: true } }))?.name ?? '',
  });

  await prisma.agreement.create({
    data: {
      id,
      documentType: 'AGREEMENT',
      customerName: input.customerName,
      customerPhone: input.customerPhone,
      customerEmail: input.customerEmail,
      packageType: input.packageType,
      customService,
      destination: input.destination,
      price: input.price.toFixed(2),
      currency: input.currency,
      notes: input.notes,
      templateId: template.id,
      templateVersion: template.version,
      status: 'DRAFT',
      createdById: userId,
      createdAt: now,
    },
  });
  return { id, html, footer: `${env.BUSINESS_NAME} · Agreement ${id}` };
}

/**
 * Step 1 of 2 for a post-casework Customer Satisfaction Letter linked to a signed agreement.
 * Reuses the exact same PDF upload, OTP verification, video recording, signing, and audit flow.
 */
export async function createSatisfactionLetter(
  parentAgreementId: string,
  input: CreateSatisfactionLetter,
  userId: string,
): Promise<AgreementDraft> {
  const parent = await getAgreementOrThrow(parentAgreementId);
  if (parent.purgedAt) {
    throw new HttpError(409, 'This agreement was purged.', 'PURGED');
  }
  if ((parent.documentType ?? 'AGREEMENT') !== 'AGREEMENT') {
    throw new HttpError(
      400,
      'Satisfaction letters can only be sent from an original agreement.',
      'INVALID_PARENT',
    );
  }
  if (parent.status !== 'SIGNED') {
    throw new HttpError(
      409,
      'The customer must sign the original agreement before sending a satisfaction letter.',
      'NOT_SIGNED',
    );
  }

  const template = input.templateId
    ? await prisma.agreementTemplate.findFirst({
        where: { id: input.templateId, active: true },
      })
    : await prisma.agreementTemplate.findFirst({
        where: { documentType: 'SATISFACTION_LETTER', active: true },
        orderBy: [{ name: 'asc' }, { version: 'desc' }],
      });
  if (!template) {
    throw new HttpError(
      400,
      'No active Customer Satisfaction Letter template found. Ask an admin to create or activate one.',
      'TEMPLATE_NOT_FOUND',
    );
  }
  if (template.documentType && template.documentType !== 'SATISFACTION_LETTER') {
    throw new HttpError(
      400,
      'Choose a Customer Satisfaction Letter template.',
      'TEMPLATE_TYPE_MISMATCH',
    );
  }

  const id = randomUUID();
  const now = new Date();
  const passportNumber = input.passportNumber?.trim() || null;
  const place = input.place?.trim() || null;
  const html = fillTemplate(template.bodyHtml, {
    businessName: env.BUSINESS_NAME,
    customerName: parent.customerName,
    customerPhone: parent.customerPhone,
    customerEmail: input.customerEmail,
    passportNumber: passportNumber ?? '—',
    place: place ?? '—',
    packageType: formatPackageLabel(parent.packageType, parent.customService, 'title'),
    destination: parent.destination,
    price: Number(
      typeof parent.price === 'object' && parent.price !== null && 'toFixed' in parent.price
        ? parent.price.toFixed(2)
        : parent.price,
    ).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }),
    currency: parent.currency,
    notes: input.notes || 'None',
    agreementId: id,
    date: istDate(now),
    issuedBy:
      (await prisma.user.findUnique({ where: { id: userId }, select: { name: true } }))?.name ?? '',
  });

  await prisma.agreement.create({
    data: {
      id,
      documentType: 'SATISFACTION_LETTER',
      parentAgreementId: parent.id,
      customerName: parent.customerName,
      customerPhone: parent.customerPhone,
      customerEmail: input.customerEmail,
      passportNumber,
      place,
      packageType: parent.packageType,
      customService: parent.customService,
      destination: parent.destination,
      price: parent.price,
      currency: parent.currency,
      notes: input.notes,
      templateId: template.id,
      templateVersion: template.version,
      status: 'DRAFT',
      createdById: userId,
      createdAt: now,
    },
  });
  return { id, html, footer: `${env.BUSINESS_NAME} · Satisfaction Letter ${id}` };
}

const draftFooter = (id: string, documentType?: DocumentType | null) =>
  documentType === 'SATISFACTION_LETTER'
    ? `${env.BUSINESS_NAME} · Satisfaction Letter ${id}`
    : `${env.BUSINESS_NAME} · Agreement ${id}`;

const formatPrice = (price: number | string | { toFixed: (n: number) => string }) =>
  Number(typeof price === 'object' && price !== null && 'toFixed' in price ? price.toFixed(2) : price).toLocaleString(
    'en-IN',
    {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    },
  );

/**
 * Rebuilds the draft HTML/footer for an agreement or satisfaction letter whose PDF upload failed.
 * Only works while the row is still in DRAFT with no PDF attached.
 */
export async function getAgreementDraft(id: string): Promise<AgreementDraft> {
  const a = await getAgreementOrThrow(id);
  if (a.purgedAt) throw new HttpError(409, 'This agreement was purged.', 'PURGED');
  if (a.originalPdfKey || a.status !== 'DRAFT') {
    throw new HttpError(409, 'This agreement already has its PDF.', 'PDF_EXISTS');
  }
  const template = await prisma.agreementTemplate.findUnique({
    where: { id: a.templateId },
  });
  if (!template) throw new HttpError(404, 'Template not found', 'TEMPLATE_NOT_FOUND');
  const issuedBy =
    (await prisma.user.findUnique({ where: { id: a.createdById }, select: { name: true } }))
      ?.name ?? '';
  const isSatisfaction = a.documentType === 'SATISFACTION_LETTER';
  const html = fillTemplate(template.bodyHtml, {
    businessName: env.BUSINESS_NAME,
    customerName: a.customerName,
    customerPhone: a.customerPhone,
    customerEmail: a.customerEmail ?? '',
    ...(isSatisfaction && {
      passportNumber: a.passportNumber ?? '—',
      place: a.place ?? '—',
    }),
    packageType: formatPackageLabel(a.packageType, a.customService, 'title'),
    destination: a.destination,
    price: formatPrice(a.price),
    currency: a.currency,
    notes: a.notes || 'None',
    agreementId: a.id,
    date: istDate(a.createdAt),
    issuedBy,
  });
  return { id: a.id, html, footer: draftFooter(a.id, a.documentType) };
}

const MAX_PDF_BYTES = 10 * 1024 * 1024;

/**
 * Step 2 of 2: stores the PDF the staff member's browser built, records its SHA-256 in the
 * agreement and the CREATED audit event, then issues the signing link and emails it. Works once
 * per agreement: the PDF can't be replaced after it's stored.
 */
export async function attachOriginalPdf(
  id: string,
  pdf: Uint8Array,
  userId: string,
  ctx: RequestContext,
  /** Tablet kiosk: no email; the link is returned once, in `signingToken`, for the customer to sign on the spot. */
  opts: { kiosk?: boolean } = {},
): Promise<AgreementListItem & { signingToken?: string }> {
  const a = await getAgreementOrThrow(id);
  if (a.originalPdfKey || a.status !== 'DRAFT') {
    throw new HttpError(409, 'This agreement already has its PDF.', 'PDF_EXISTS');
  }
  if (pdf.length === 0 || pdf.length > MAX_PDF_BYTES) {
    throw new HttpError(400, 'The PDF is empty or larger than 10 MB.', 'INVALID_PDF');
  }
  // Untrusted bytes: accept only something pdf-lib can open as a real, non-empty PDF.
  const pages = await PDFDocument.load(pdf)
    .then((d) => d.getPageCount())
    .catch(() => 0);
  if (Buffer.from(pdf.subarray(0, 5)).toString('latin1') !== '%PDF-' || pages < 1 || pages > 100) {
    throw new HttpError(400, 'That file is not a valid agreement PDF.', 'INVALID_PDF');
  }

  const originalPdfSha256 = sha256Hex(pdf);
  const originalPdfKey = keys.originalPdf(id);
  await putObject(originalPdfKey, pdf, 'application/pdf');

  const { token, hash } = generateToken();
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.agreement.updateMany({
      where: { id, status: 'DRAFT', originalPdfKey: null },
      data: {
        originalPdfKey,
        originalPdfSha256,
        signingTokenHash: hash,
        tokenExpiresAt: new Date(Date.now() + env.TOKEN_TTL_HOURS * 3_600_000),
        ...(opts.kiosk && { status: 'SENT' as const }),
      },
    });
    if (!count) throw new HttpError(409, 'This agreement already has its PDF.', 'PDF_EXISTS');
    await appendAuditEvent(
      id,
      'CREATED',
      ctx,
      {
        createdById: a.createdById,
        uploadedById: userId,
        documentType: a.documentType ?? 'AGREEMENT',
        ...(a.parentAgreementId && { parentAgreementId: a.parentAgreementId }),
        templateId: a.templateId,
        templateVersion: a.templateVersion,
        originalPdfSha256,
        pages,
        ...(opts.kiosk && { kiosk: true }),
      },
      tx,
    );
  });

  if (!opts.kiosk) await sendSigningLink(id, token, ctx);
  const item = await prisma.agreement
    .findUniqueOrThrow({ where: { id }, select: listSelect })
    .then(toListItem);
  return opts.kiosk ? { ...item, signingToken: token } : item;
}

/** Emails the signing link. Returns whether the provider accepted it; failures are logged as MESSAGE_FAILED. */
async function sendSigningLink(
  agreementId: string,
  token: string,
  ctx: RequestContext,
): Promise<boolean> {
  const email = getEmail();
  const a = await prisma.agreement.findUniqueOrThrow({ where: { id: agreementId } });
  try {
    if (!a.customerEmail) throw new Error('agreement has no customer email');
    const msg = signingLinkEmail({
      name: a.customerName,
      business: env.BUSINESS_NAME,
      link: signingLink(token),
      expiresAt: istDateTime(a.tokenExpiresAt!),
      support: env.SUPPORT_EMAIL,
      isSatisfactionLetter: a.documentType === 'SATISFACTION_LETTER',
    });
    const { messageId } = await email.send({
      to: { email: a.customerEmail, name: a.customerName },
      ...msg,
    });
    await prisma.$transaction(async (tx) => {
      // Only DRAFT → SENT; a resend must never move a further-along agreement backwards.
      await tx.agreement.updateMany({
        where: { id: agreementId, status: 'DRAFT' },
        data: { status: 'SENT' },
      });
      await appendAuditEvent(
        agreementId,
        'MESSAGE_SENT',
        ctx,
        { channel: 'email', provider: email.name, to: a.customerEmail, messageId },
        tx,
      );
    });
    return true;
  } catch (err) {
    logger.error({ err: (err as Error).message, agreementId }, 'sending signing link failed');
    await appendAuditEvent(agreementId, 'MESSAGE_FAILED', ctx, {
      channel: 'email',
      provider: email.name,
      error: (err as Error).message.slice(0, 200),
    });
    return false;
  }
}

export async function listAgreements(
  raw: ListAgreementsQuery,
): Promise<Paginated<AgreementListItem>> {
  const { q, status, documentType, packageType, from, to, page, pageSize } =
    listAgreementsQuery.parse(raw);
  const where: Prisma.AgreementWhereInput = {
    ...(status && { status }),
    ...(documentType && { documentType }),
    ...(packageType && { packageType }),
    // Dates are picked in IST, the business's timezone.
    ...((from || to) && {
      createdAt: {
        ...(from && { gte: new Date(`${from}T00:00:00+05:30`) }),
        ...(to && { lte: new Date(`${to}T23:59:59.999+05:30`) }),
      },
    }),
    ...(q && {
      OR: [
        { customerName: { contains: q } }, // MySQL's default collation is case-insensitive
        { customerPhone: { contains: q.replace(/[\s-]/g, '') } },
        { customService: { contains: q } },
        { id: q },
      ],
    }),
  };
  const [items, total] = await prisma.$transaction([
    prisma.agreement.findMany({
      where,
      select: listSelect,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.agreement.count({ where }),
  ]);
  const parentIds = items
    .filter((i) => (i.documentType ?? 'AGREEMENT') === 'AGREEMENT' && i.status === 'SIGNED')
    .map((i) => i.id);
  const latestByParent = new Map<string, FollowUpLetterSummary>();
  if (parentIds.length > 0) {
    const letters = await prisma.agreement.findMany({
      where: {
        parentAgreementId: { in: parentIds },
        documentType: 'SATISFACTION_LETTER',
      },
      select: {
        id: true,
        parentAgreementId: true,
        status: true,
        createdAt: true,
        signedAt: true,
        passportNumber: true,
        place: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    for (const l of letters) {
      if (l.parentAgreementId && !latestByParent.has(l.parentAgreementId)) {
        latestByParent.set(l.parentAgreementId, toFollowUpSummary(l));
      }
    }
  }
  return {
    items: items.map((i) => ({
      ...toListItem(i),
      latestSatisfactionLetter: latestByParent.get(i.id) ?? null,
    })),
    total,
    page,
    pageSize,
  };
}

// ---------- Staff: detail and actions ----------

export async function getAgreementOrThrow(id: string) {
  const a = await prisma.agreement.findUnique({ where: { id } });
  if (!a) throw new HttpError(404, 'Agreement not found', 'NOT_FOUND');
  return a;
}

export async function getAgreementDetail(id: string): Promise<AgreementDetail> {
  const a = await prisma.agreement.findUnique({
    where: { id },
    include: {
      createdBy: { select: { id: true, name: true } },
      auditEvents: { orderBy: { seq: 'asc' } },
    },
  });
  if (!a) throw new HttpError(404, 'Agreement not found', 'NOT_FOUND');
  const followUpRows =
    (a.documentType ?? 'AGREEMENT') === 'AGREEMENT'
      ? await prisma.agreement.findMany({
          where: { parentAgreementId: a.id, documentType: 'SATISFACTION_LETTER' },
          select: {
            id: true,
            status: true,
            createdAt: true,
            signedAt: true,
            passportNumber: true,
            place: true,
          },
          orderBy: { createdAt: 'desc' },
        })
      : [];
  const followUpLetters = followUpRows.map(toFollowUpSummary);
  return {
    ...toListItem(a),
    customerEmail: a.customerEmail,
    passportNumber: a.passportNumber ?? null,
    place: a.place ?? null,
    price: a.price.toFixed(2),
    currency: a.currency,
    notes: a.notes,
    templateId: a.templateId,
    templateVersion: a.templateVersion,
    consentTextVersion: a.consentTextVersion,
    createdBy: a.createdBy,
    signedAt: a.signedAt?.toISOString() ?? null,
    retentionDueAt: a.retentionDueAt?.toISOString() ?? null,
    purgedAt: a.purgedAt?.toISOString() ?? null,
    originalPdfSha256: a.originalPdfSha256,
    signedPdfSha256: a.signedPdfSha256,
    hasVideo: !!a.videoKey,
    videoSha256: a.videoSha256,
    videoMimeType: a.videoMimeType,
    videoDurationSec: a.videoDurationSec,
    latestSatisfactionLetter: followUpLetters[0] ?? null,
    followUpLetters,
    events: a.auditEvents.map((e) => ({
      id: e.id,
      seq: e.seq,
      type: e.type,
      ip: e.ip,
      userAgent: e.userAgent,
      deviceInfo: e.deviceInfo,
      metadata: e.metadata,
      createdAt: e.createdAt.toISOString(),
      hash: e.hash,
    })),
  };
}

const OPEN_STATUSES = ['DRAFT', 'SENT', 'OPENED', 'VERIFIED', 'EXPIRED'] as const;

/** Where an EXPIRED agreement goes back to when its link becomes valid again. */
async function statusBeforeExpiry(agreementId: string) {
  const events = await prisma.auditEvent.findMany({
    where: { agreementId, type: { in: ['OPENED', 'OTP_VERIFIED', 'MESSAGE_SENT'] } },
    select: { type: true },
  });
  const t = new Set(events.map((e) => e.type));
  return t.has('OTP_VERIFIED')
    ? 'VERIFIED'
    : t.has('OPENED')
      ? 'OPENED'
      : t.has('MESSAGE_SENT')
        ? 'SENT'
        : 'DRAFT';
}

function assertOpen(a: { status: string; purgedAt: Date | null }) {
  if (a.purgedAt) throw new HttpError(409, 'This agreement was purged.', 'PURGED');
  if (a.status === 'SIGNED')
    throw new HttpError(409, 'This agreement is already signed.', 'ALREADY_SIGNED');
  if (a.status === 'CANCELLED')
    throw new HttpError(409, 'This agreement is cancelled.', 'CANCELLED');
}

export async function cancelAgreement(
  id: string,
  reason: string | undefined,
  userId: string,
  ctx: RequestContext,
) {
  const a = await getAgreementOrThrow(id);
  assertOpen(a);
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.agreement.updateMany({
      where: { id, status: { in: [...OPEN_STATUSES] } },
      data: { status: 'CANCELLED' },
    });
    if (!count) throw new HttpError(409, 'This agreement changed. Please reload.', 'CONFLICT');
    await appendAuditEvent(id, 'CANCELLED', ctx, { byUserId: userId, reason: reason ?? null }, tx);
  });
}

export async function extendExpiry(id: string, hours: number, userId: string, ctx: RequestContext) {
  const a = await getAgreementOrThrow(id);
  assertOpen(a);
  const base = Math.max(Date.now(), a.tokenExpiresAt?.getTime() ?? 0);
  const tokenExpiresAt = new Date(base + hours * 3_600_000);
  const status = a.status === 'EXPIRED' ? await statusBeforeExpiry(id) : a.status;
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.agreement.updateMany({
      where: { id, status: a.status },
      data: { tokenExpiresAt, status },
    });
    if (!count) throw new HttpError(409, 'This agreement changed. Please reload.', 'CONFLICT');
    await appendAuditEvent(
      id,
      'EXPIRY_EXTENDED',
      ctx,
      {
        byUserId: userId,
        previousExpiry: a.tokenExpiresAt?.toISOString() ?? null,
        newExpiry: tokenExpiresAt.toISOString(),
      },
      tx,
    );
  });
}

/** Issues a fresh link (the old link and any signing session stop working) and sends it. */
export async function resendLink(id: string, userId: string, ctx: RequestContext) {
  const a = await getAgreementOrThrow(id);
  assertOpen(a);
  if (!a.originalPdfKey)
    throw new HttpError(409, 'The agreement PDF was never uploaded.', 'NO_PDF');
  const { token, hash } = generateToken();
  const tokenExpiresAt = new Date(Date.now() + env.TOKEN_TTL_HOURS * 3_600_000);
  const status = a.status === 'EXPIRED' ? await statusBeforeExpiry(id) : a.status;
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.agreement.updateMany({
      where: { id, status: a.status },
      data: { signingTokenHash: hash, tokenExpiresAt, status },
    });
    if (!count) throw new HttpError(409, 'This agreement changed. Please reload.', 'CONFLICT');
    await appendAuditEvent(
      id,
      'RESENT',
      ctx,
      { byUserId: userId, tokenExpiresAt: tokenExpiresAt.toISOString() },
      tx,
    );
  });
  return { sent: await sendSigningLink(id, token, ctx) };
}

/** Emails a link to view/download the signed agreement PDF (never the video). */
export async function sendSignedCopyEmail(
  agreementId: string,
  token: string,
  signedAt: Date,
  ctx: RequestContext,
): Promise<boolean> {
  const email = getEmail();
  const a = await prisma.agreement.findUniqueOrThrow({ where: { id: agreementId } });
  if (!a.customerEmail) return false;
  try {
    const msg = signedAgreementEmail({
      name: a.customerName,
      business: env.BUSINESS_NAME,
      link: signedCopyLink(token),
      signedAt: istDateTime(signedAt),
      agreementId: a.id,
      support: env.SUPPORT_EMAIL,
      isSatisfactionLetter: a.documentType === 'SATISFACTION_LETTER',
    });
    const { messageId } = await email.send({
      to: { email: a.customerEmail, name: a.customerName },
      ...msg,
    });
    await prisma.$transaction(async (tx) => {
      await tx.agreement.update({
        where: { id: agreementId },
        data: { signedCopySentAt: new Date() },
      });
      await appendAuditEvent(
        agreementId,
        'SIGNED_COPY_SENT',
        ctx,
        { channel: 'email', provider: email.name, to: a.customerEmail, messageId },
        tx,
      );
    });
    return true;
  } catch (err) {
    logger.error({ err: (err as Error).message, agreementId }, 'sending signed copy email failed');
    await appendAuditEvent(agreementId, 'SIGNED_COPY_FAILED', ctx, {
      channel: 'email',
      provider: email.name,
      error: (err as Error).message.slice(0, 200),
    });
    return false;
  }
}

export async function resendSignedCopy(id: string, userId: string, ctx: RequestContext) {
  const a = await getAgreementOrThrow(id);
  if (a.purgedAt) throw new HttpError(409, 'This agreement was purged.', 'PURGED');
  if (a.status !== 'SIGNED' || !a.signedPdfKey || !a.signedAt) {
    throw new HttpError(409, 'This agreement is not signed yet.', 'NOT_SIGNED');
  }
  if (!a.customerEmail) {
    throw new HttpError(400, 'Customer has no email address.', 'NO_EMAIL');
  }
  const { token, hash } = generateToken();
  await prisma.agreement.update({
    where: { id },
    data: { signedCopyTokenHash: hash },
  });
  const sent = await sendSignedCopyEmail(id, token, a.signedAt, ctx);
  logger.info({ agreementId: id, userId, sent }, 'resent signed copy email');
  return { sent };
}
