import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { TEMP_ID_BUCKET, verifyAdminRequest } from '@/lib/auth-security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (!verifyAdminRequest(req)) {
    return NextResponse.json({ error: '관리자 비밀번호가 올바르지 않습니다.' }, { status: 401 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const id = String(body?.id || '').trim();
    const action = String(body?.action || '').trim();
    const rejectReason = String(body?.rejectReason || '').trim();

    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return NextResponse.json({ error: '잘못된 요청 ID입니다.' }, { status: 400 });
    }
    if (action !== 'APPROVE' && action !== 'REJECT') {
      return NextResponse.json({ error: '허용되지 않은 처리 유형입니다.' }, { status: 400 });
    }
    if (action === 'REJECT' && !rejectReason) {
      return NextResponse.json({ error: '반려 사유를 입력해 주세요.' }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { data: record, error: fetchErr } = await supabase
      .from('student_verifications')
      .select('id, auth_type, image_path, status')
      .eq('id', id)
      .maybeSingle();

    if (fetchErr) throw fetchErr;
    if (!record || record.auth_type !== 'STUDENT_ID' || record.status !== 'PENDING') {
      return NextResponse.json(
        { error: '대기 중인 학생증 인증 건을 찾을 수 없습니다.' },
        { status: 404 }
      );
    }

    if (record.image_path) {
      const { error: removeErr } = await supabase.storage
        .from(TEMP_ID_BUCKET)
        .remove([record.image_path]);
      if (removeErr) {
        console.error('[remove student id failed]', removeErr);
        return NextResponse.json(
          { error: '임시 이미지 삭제에 실패하여 처리를 중단했습니다. 다시 시도해 주세요.' },
          { status: 500 }
        );
      }
    }

    const nextStatus = action === 'APPROVE' ? 'VERIFIED' : 'REJECTED';
    const { error: updateErr } = await supabase
      .from('student_verifications')
      .update({
        status: nextStatus,
        image_path: null,
        reject_reason: action === 'REJECT' ? rejectReason.slice(0, 200) : null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('status', 'PENDING');

    if (updateErr) throw updateErr;

    return NextResponse.json({
      ok: true,
      id,
      status: nextStatus,
      imageDeleted: true,
    });
  } catch (err: any) {
    console.error('[admin/verify-student-id]', err);
    return NextResponse.json(
      { error: '검수 처리 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}