import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import {
  VERIFY_COOKIE_NAME,
  hashIdentifier,
  hashOtp,
  isAllowedUniversityEmail,
  safeEqual,
  signVerificationCookie,
} from '@/lib/auth-security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const email = String(body?.email || '').trim().toLowerCase();
    const code = String(body?.code || '').trim();

    if (!isAllowedUniversityEmail(email)) {
      return NextResponse.json(
        { error: '올바른 학교 웹메일(@sungkyul.ac.kr)을 입력해 주세요.' },
        { status: 400 }
      );
    }
    if (!/^\d{6}$/.test(code)) {
      return NextResponse.json(
        { error: '6자리 숫자 인증번호를 입력해 주세요.' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const identifierHash = hashIdentifier('EMAIL_OTP', email);

    const { data: record, error: fetchErr } = await supabase
      .from('student_verifications')
      .select('id, auth_type, otp_code, expires_at, attempt_count, locked_until, status')
      .eq('identifier_hash', identifierHash)
      .maybeSingle();

    if (fetchErr) throw fetchErr;
    if (!record || record.auth_type !== 'EMAIL_OTP') {
      return NextResponse.json(
        { error: '인증 요청 내역이 없습니다. 인증번호를 먼저 발송해 주세요.' },
        { status: 404 }
      );
    }

    if (record.status === 'VERIFIED') {
      return NextResponse.json(
        { error: '이미 인증이 완료된 이메일입니다.' },
        { status: 409 }
      );
    }

    const nowMs = Date.now();
    if (record.locked_until && new Date(record.locked_until).getTime() > nowMs) {
      return NextResponse.json(
        { error: '시도 횟수 초과로 일시 차단되었습니다. 잠시 후 다시 시도해 주세요.' },
        { status: 429 }
      );
    }

    if (
      !record.otp_code ||
      !record.expires_at ||
      new Date(record.expires_at).getTime() < nowMs
    ) {
      await supabase
        .from('student_verifications')
        .update({ otp_code: null, expires_at: null, updated_at: new Date(nowMs).toISOString() })
        .eq('id', record.id);
      return NextResponse.json(
        { error: '인증번호 유효시간(5분)이 만료되었습니다. 다시 발송해 주세요.' },
        { status: 400 }
      );
    }

    if (record.attempt_count >= 5) {
      const lockUntil = new Date(nowMs + 15 * 60_000).toISOString();
      await supabase
        .from('student_verifications')
        .update({
          otp_code: null,
          expires_at: null,
          locked_until: lockUntil,
          updated_at: new Date(nowMs).toISOString(),
        })
        .eq('id', record.id);
      return NextResponse.json(
        { error: '입력 횟수(5회)를 초과했습니다. 15분 후 다시 시도해 주세요.' },
        { status: 429 }
      );
    }

    const expectedHash = hashOtp(code, identifierHash);
    if (!safeEqual(record.otp_code, expectedHash)) {
      const nextCount = (record.attempt_count || 0) + 1;
      const shouldLock = nextCount >= 5;
      await supabase
        .from('student_verifications')
        .update({
          attempt_count: nextCount,
          otp_code: shouldLock ? null : record.otp_code,
          expires_at: shouldLock ? null : record.expires_at,
          locked_until: shouldLock ? new Date(nowMs + 15 * 60_000).toISOString() : null,
          updated_at: new Date(nowMs).toISOString(),
        })
        .eq('id', record.id)
        .eq('status', 'PENDING');

      return NextResponse.json(
        {
          error: shouldLock
            ? '입력 횟수(5회)를 초과하여 15분간 잠금 처리되었습니다.'
            : `인증번호가 일치하지 않습니다. (남은 횟수: ${5 - nextCount}회)`,
        },
        { status: shouldLock ? 429 : 400 }
      );
    }

    const { data: updated, error: updateErr } = await supabase
      .from('student_verifications')
      .update({
        status: 'VERIFIED',
        otp_code: null,
        expires_at: null,
        attempt_count: 0,
        locked_until: null,
        updated_at: new Date(nowMs).toISOString(),
      })
      .eq('id', record.id)
      .eq('status', 'PENDING')
      .eq('attempt_count', record.attempt_count)
      .select('id')
      .maybeSingle();

    if (updateErr) throw updateErr;
    if (!updated) {
      return NextResponse.json(
        { error: '이미 처리되었거나 요청이 충돌했습니다. 다시 시도해 주세요.' },
        { status: 409 }
      );
    }

    const sessionToken = signVerificationCookie(identifierHash, 'EMAIL_OTP');
    const res = NextResponse.json({ ok: true, status: 'VERIFIED' });
    res.cookies.set(VERIFY_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (err: any) {
    console.error('[email/verify]', err);
    return NextResponse.json(
      { error: '인증 확인 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}