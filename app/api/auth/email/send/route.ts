import { NextResponse } from 'next/server';
import nodemailer from 'nodemailer';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import {
  generateOtp6,
  hashIdentifier,
  hashOtp,
  isAllowedUniversityEmail,
} from '@/lib/auth-security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const email = String(body?.email || '').trim().toLowerCase();

    if (!isAllowedUniversityEmail(email)) {
      return NextResponse.json(
        { error: '허용된 학교 웹메일(@sungkyul.ac.kr)만 입력할 수 있습니다.' },
        { status: 400 }
      );
    }

    const gmailUser = process.env.GMAIL_USER;
    const gmailPass = process.env.GMAIL_APP_PASSWORD;
    if (!gmailUser || !gmailPass) {
      return NextResponse.json(
        { error: '메일 발송 환경변수가 설정되지 않았습니다.' },
        { status: 500 }
      );
    }

    const supabase = getSupabaseAdmin();
    const identifierHash = hashIdentifier('EMAIL_OTP', email);

    const { data: existing, error: fetchErr } = await supabase
      .from('student_verifications')
      .select('id, status, last_sent_at, locked_until')
      .eq('identifier_hash', identifierHash)
      .maybeSingle();

    if (fetchErr) throw fetchErr;

    if (existing?.status === 'VERIFIED') {
      return NextResponse.json(
        { error: '이미 인증이 완료된 교내 웹메일입니다.' },
        { status: 409 }
      );
    }

    const nowMs = Date.now();
    if (existing?.locked_until && new Date(existing.locked_until).getTime() > nowMs) {
      const remainMin = Math.ceil((new Date(existing.locked_until).getTime() - nowMs) / 60000);
      return NextResponse.json(
        { error: `인증 시도 횟수 초과로 일시 제한되었습니다. 약 ${remainMin}분 후 다시 시도해 주세요.` },
        { status: 429 }
      );
    }

    if (existing?.last_sent_at && nowMs - new Date(existing.last_sent_at).getTime() < 60_000) {
      const waitSec = Math.ceil((60_000 - (nowMs - new Date(existing.last_sent_at).getTime())) / 1000);
      return NextResponse.json(
        { error: `재발송 대기 중입니다. ${waitSec}초 후 다시 요청해 주세요.` },
        { status: 429 }
      );
    }

    const otp = generateOtp6();
    const otpHash = hashOtp(otp, identifierHash);
    const nowIso = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + 5 * 60_000).toISOString();

    const { error: upsertErr } = await supabase
      .from('student_verifications')
      .upsert(
        {
          auth_type: 'EMAIL_OTP',
          identifier_hash: identifierHash,
          otp_code: otpHash,
          expires_at: expiresAt,
          attempt_count: 0,
          last_sent_at: nowIso,
          locked_until: null,
          image_path: null,
          status: 'PENDING',
          reject_reason: null,
          updated_at: nowIso,
        },
        { onConflict: 'identifier_hash' }
      );

    if (upsertErr) throw upsertErr;

    try {
      const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: { user: gmailUser, pass: gmailPass },
      });

      await transporter.sendMail({
        from: `"성결대 학생총회 지원 플랫폼" <${gmailUser}>`,
        to: email,
        subject: '[성결대 학생총회 지원] 재학생 인증번호 (5분 유효)',
        html: `
          <div style="font-family: sans-serif; line-height: 1.6; color: #111827;">
            <h2 style="color: #103575;">재학생 교내 웹메일 인증</h2>
            <p>아래 6자리 인증번호를 입력해 주세요. 인증번호는 <strong>5분간</strong> 유효합니다.</p>
            <p style="font-size: 28px; font-weight: 900; letter-spacing: 6px; color: #1B56B8; background: #f4f7fc; padding: 14px 20px; display: inline-block; border-radius: 10px;">
              ${otp}
            </p>
            <p style="font-size: 12px; color: #6b7280; margin-top: 16px;">
              본인이 요청하지 않았다면 이 메일을 무시해 주세요. 입력한 이메일 원문은 서버에 저장되지 않습니다.
            </p>
          </div>
        `,
      });
    } catch (mailErr) {
      await supabase
        .from('student_verifications')
        .update({ otp_code: null, expires_at: null, last_sent_at: null })
        .eq('identifier_hash', identifierHash);
      throw mailErr;
    }

    return NextResponse.json({ ok: true, expiresAt });
  } catch (err: any) {
    console.error('[email/send]', err);
    return NextResponse.json(
      { error: '인증번호 발송 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.' },
      { status: 500 }
    );
  }
}