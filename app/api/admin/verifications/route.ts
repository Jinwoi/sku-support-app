import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { TEMP_ID_BUCKET, verifyAdminRequest } from '@/lib/auth-security';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  if (!verifyAdminRequest(req)) {
    return NextResponse.json({ error: '관리자 비밀번호가 올바르지 않습니다.' }, { status: 401 });
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('student_verifications')
      .select('id, auth_type, image_path, status, created_at')
      .eq('auth_type', 'STUDENT_ID')
      .eq('status', 'PENDING')
      .order('created_at', { ascending: true });

    if (error) throw error;

    const items = await Promise.all(
      (data || []).map(async (row) => {
        let signedUrl: string | null = null;
        if (row.image_path) {
          const { data: signed } = await supabase.storage
            .from(TEMP_ID_BUCKET)
            .createSignedUrl(row.image_path, 60);
          signedUrl = signed?.signedUrl || null;
        }
        return {
          id: row.id,
          auth_type: row.auth_type,
          status: row.status,
          created_at: row.created_at,
          signed_url: signedUrl,
        };
      })
    );

    return NextResponse.json(
      { items },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err: any) {
    console.error('[admin/verifications]', err);
    return NextResponse.json(
      { error: '대기 목록을 불러오는 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}