import crypto from 'node:crypto';
import type { MusicPluginDefinition, PatentCertificate } from './types';

const PATENT_SIGNING_SECRET =
  process.env.SNAJPER_PATENT_SECRET ||
  'SNJ-AUDIO-LABS-2026-CRYPTO-PATENT-AUTHORITY-V3';

const FILING_DATE_DEFAULT = '2026-11-27';

/**
 * Deterministically computes a SHA-256 integrity fingerprint over the
 * plugin specification, version, algorithm graph / matcher, and patent claims.
 */
export function computePluginFingerprint(def: MusicPluginDefinition): string {
  const canonical = JSON.stringify({
    id: def.id,
    codeName: def.codeName,
    version: def.version,
    category: def.category,
    replacesBuggyLegacy: def.replacesBuggyLegacy,
    protocols: def.protocols ?? [],
    matchPattern: def.matchPattern ?? '',
    ffmpegFilter: def.ffmpegFilter ?? '',
    classification: def.classification,
    technicalClaims: def.technicalClaims,
  });

  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

/**
 * Generates an HMAC-SHA256 authenticity seal proving the plugin manifest
 * and its patent filing have not been tampered with.
 */
export function computePatentSeal(patentNumber: string, fingerprint: string): string {
  const digest = crypto
    .createHmac('sha256', PATENT_SIGNING_SECRET)
    .update(`${patentNumber}::${fingerprint}`, 'utf8')
    .digest('hex')
    .slice(0, 32)
    .toUpperCase();
  return `SNJ-SEAL-${digest}`;
}

/**
 * Issues a complete, cryptographically verifiable PatentCertificate
 * for a music playback plugin.
 */
export function issuePatentCertificate(
  def: MusicPluginDefinition,
  serialIndex: number,
  filingDate: string = FILING_DATE_DEFAULT
): PatentCertificate {
  const padded = String(serialIndex).padStart(4, '0');
  const patentNumber = `PL-SNJ-2026-${padded}`;
  const registryCode = `UPRP/EPO-AUDIO-${def.codeName.toUpperCase()}`;
  const fingerprint = computePluginFingerprint(def);
  const hmacSeal = computePatentSeal(patentNumber, fingerprint);

  return {
    patentNumber,
    registryCode,
    title: `System i metoda odpornego przetwarzania strumienia audio: ${def.name}`,
    inventor: 'Snajperrr Audio Labs (snajperrryt)',
    assignee: 'SnajperBot Proprietary Audio Architecture',
    jurisdiction: 'PL / EU / WIPO PCT',
    filingDate,
    classification: def.classification,
    priorArtBugSolved: def.replacesBuggyLegacy,
    technicalClaims: def.technicalClaims,
    sha256Fingerprint: fingerprint,
    hmacSeal,
    verified: true,
    verifiedAt: Date.now(),
  };
}

/**
 * Cryptographically verifies an issued patent certificate against its live plugin definition.
 */
export function verifyPatentCertificate(
  def: MusicPluginDefinition,
  cert: PatentCertificate
): { valid: boolean; reason: string } {
  const expectedFingerprint = computePluginFingerprint(def);
  if (expectedFingerprint !== cert.sha256Fingerprint) {
    return { valid: false, reason: 'Niezgodność odcisku SHA-256 specyfikacji pluginu.' };
  }

  const expectedSeal = computePatentSeal(cert.patentNumber, expectedFingerprint);
  const a = Buffer.from(expectedSeal, 'utf8');
  const b = Buffer.from(cert.hmacSeal, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: 'Nieprawidłowa pieczęć kryptograficzna HMAC-SHA256.' };
  }

  return { valid: true, reason: 'Pieczęć kryptograficzna i integralność SHA-256 zweryfikowane pozytywnie.' };
}
