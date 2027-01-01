import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import {
  MAX_IMAGE_BYTES,
  TEMP_ID_BUCKET,
  detectImageType,
  hashIdentifier,
} from '@/lib/auth-security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const studentId = String(formData.get('studentId') || '').trim();
    const file = formData.get('file');

    if (!/^\d{8,10}$/.test(studentId)) {
      return NextResponse.json(
        { error: '올바른 학번(숫자 8~10자리)을 입력해 주세요.' },
        { status: 400 }
      );
    }

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: '모바일 학생증 이미지 파일을 첨부해 주세요.' },
        { status: 400 }
      );
    }

    if (file.size === 0 || file.size > MAX_IMAGE_BYTES) {
      return NextResponse.json(
        { error: 'JPG 또는 PNG 이미지(최대 5MB)만 업로드할 수 있습니다.' },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const detected = detectImageType(buffer);
    if (!detected) {
      return NextResponse.json(
        { error: '실제 JPG 또는 PNG 이미지 파일만 업로드할 수 있습니다.' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const identifierHash = hashIdentifier('STUDENT_ID', studentId);

    const { data: existing, error: fetchErr } = await supabase
      .from('student_verifications')
      .select('id, status, image_path')
      .eq('identifier_hash', identifierHash)
      .maybeSingle();

    if (fetchErr) throw fetchErr;
    if (existing?.status === 'VERIFIED') {
      return NextResponse.json(
        { error: '이미 인증이 완료된 학번입니다.' },
        { status: 409 }
      );
    }
    if (existing?.status === 'PENDING') {
      return NextResponse.json(
        { error: '이미 관리자 검수 대기 중인 학번입니다. 승인 완료를 기다려 주세요.' },
        { status: 409 }
      );
    }

    const objectPath = `pending/${crypto.randomUUID()}.${detected.ext}`;
    const { error: uploadErr } = await supabase.storage
      .from(TEMP_ID_BUCKET)
      .upload(objectPath, buffer, {
        contentType: detected.mime,
        upsert: false,
        cacheControl: '0',
      });
    if (uploadErr) throw uploadErr;

    const nowIso = new Date().toISOString();
    let dbError: any = null;

    if (existing) {
      if (existing.image_path) {
        await supabase.storage.from(TEMP_ID_BUCKET).remove([existing.image_path]);
      }
      const { error } = await supabase
        .from('student_verifications')
        .update({
          auth_type: 'STUDENT_ID',
          image_path: objectPath,
          status: 'PENDING',
          reject_reason: null,
          updated_at: nowIso,
        })
        .eq('id', existing.id);
      dbError = error;
    } else {
      const { error } = await supabase.from('student_verifications').insert({
        auth_type: 'STUDENT_ID',
        identifier_hash: identifierHash,
        image_path: objectPath,
        status: 'PENDING',
        created_at: nowIso,
        updated_at: nowIso,
      });
      dbError = error;
    }

    if (dbError) {
      await supabase.storage.from(TEMP_ID_BUCKET).remove([objectPath]);
      throw dbError;
    }

    return NextResponse.json({
      ok: true,
      status: 'PENDING',
      message: '수동 인증 요청이 접수되었습니다. 관리자 검수 및 승인 즉시 원본 사진은 영구 삭제됩니다.',
    });
  } catch (err: any) {
    console.error('[student-id/upload]', err);
    return NextResponse.json(
      { error: '업로드 처리 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.' },
      { status: 500 }
    );
  }
}