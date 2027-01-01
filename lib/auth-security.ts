import crypto from 'crypto';

export const ALLOWED_EMAIL_DOMAINS = ['@sungkyul.ac.kr'];
export const VERIFY_COOKIE_NAME = 'sku_verify_session';
export const TEMP_ID_BUCKET = 'temp-student-ids';
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5MB

function getEnv(name: string): string {
  const val = process.env[name];
  if (!val) throw new Error(`환경변수 ${name}이(가) 설정되지 않았습니다.`);
  return val;
}

export function safeEqual(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hb = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(ha, hb);
}

export function hmacHex(data: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(data, 'utf8').digest('hex');
}

export function hashIdentifier(authType: 'EMAIL_OTP' | 'STUDENT_ID', rawValue: string): string {
  const normalized =
    authType === 'EMAIL_OTP' ? rawValue.trim().toLowerCase() : rawValue.trim();
  // 이메일·학번 네임스페이스 분리 + 서버 비밀키(AUTH_PEPPER) HMAC
  return hmacHex(`${authType}:${normalized}`, getEnv('AUTH_PEPPER'));
}

export function generateOtp6(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtp(otp: string, identifierHash: string): string {
  return hmacHex(`OTP:${identifierHash}:${otp}`, getEnv('AUTH_PEPPER'));
}

export function isAllowedUniversityEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  const basicRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return (
    basicRegex.test(normalized) &&
    ALLOWED_EMAIL_DOMAINS.some((domain) => normalized.endsWith(domain))
  );
}

export function signVerificationCookie(
  identifierHash: string,
  authType: 'EMAIL_OTP' | 'STUDENT_ID'
): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = {
    h: identifierHash,
    t: authType,
    iat: nowSec,
    exp: nowSec + 60 * 60 * 24 * 7, // 7일 유효
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getEnv('SESSION_SECRET'))
    .update(payloadB64, 'utf8')
    .digest('base64url');
  return `${payloadB64}.${sig}`;
}

export function verifyVerificationCookie(token?: string | null): {
  h: string;
  t: 'EMAIL_OTP' | 'STUDENT_ID';
  exp: number;
} | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getEnv('SESSION_SECRET'))
    .update(payloadB64, 'utf8')
    .digest('base64url');
  if (!safeEqual(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!parsed?.h || !parsed?.t || typeof parsed.exp !== 'number') return null;
    if (parsed.exp <= Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function verifyAdminRequest(req: Request): boolean {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return false;
  const provided = req.headers.get('x-admin-password') || '';
  if (!provided) return false;
  return safeEqual(provided, expected);
}

/**
 * 확장자·MIME 위조 방지를 위한 실제 파일 헤더(매직 바이트) 검사
 */
export function detectImageType(
  buffer: Buffer
): { ext: 'jpg' | 'png'; mime: 'image/jpeg' | 'image/png' } | null {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }
  return null;
}