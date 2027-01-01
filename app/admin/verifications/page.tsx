'use client';

import React, { useState } from 'react';
import Link from 'next/link';

interface PendingItem {
  id: string;
  auth_type: string;
  status: string;
  created_at: string;
  signed_url: string | null;
}

const REJECT_PRESETS = ['마스킹 미흡', '식별 불가(흐림)', '성결대 학생증 아님', '유효기간/학번 미표시'];

export default function AdminVerificationsPage() {
  const [password, setPassword] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [items, setItems] = useState<PendingItem[]>([]);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  async function loadPending(pw: string) {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/admin/verifications', {
        headers: { 'x-admin-password': pw },
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) {
        setUnlocked(false);
        setErrorMsg(data.error || '접속 실패');
        return;
      }
      setUnlocked(true);
      setItems(data.items || []);
    } catch {
      setErrorMsg('목록 조회 중 네트워크 오류가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  }

  async function handleAction(id: string, action: 'APPROVE' | 'REJECT') {
    const reason = (reasons[id] || '').trim();
    if (action === 'REJECT' && !reason) {
      alert('반려 사유를 입력하거나 선택해 주세요.');
      return;
    }

    const label = action === 'APPROVE' ? '승인 및 사진 즉시 영구 파기' : '반려 및 사진 즉시 영구 파기';
    if (!confirm(`정말 [${label}] 처리하시겠습니까? 원본 이미지는 복구할 수 없습니다.`)) return;

    setBusyId(id);
    try {
      const res = await fetch('/api/admin/verify-student-id', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-password': password,
        },
        body: JSON.stringify({ id, action, rejectReason: reason }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || '처리 실패');
        return;
      }
      setItems((prev) => prev.filter((item) => item.id !== id));
      alert(`${label}가 완료되었습니다.`);
    } catch {
      alert('요청 중 네트워크 오류가 발생했습니다.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="min-h-screen bg-[#f4f7fc] text-slate-900">
      <header className="sticky top-0 z-20 bg-[#103575] text-white px-4 md:px-8 py-3 flex items-center justify-between shadow-sm">
        <span className="font-extrabold text-[15px]">관리자 학생증 검수 · 즉시 파기</span>
        <Link href="/" className="text-xs font-bold border border-white/50 px-3 py-1.5 rounded-full">
          ← 홈으로
        </Link>
      </header>

      <main className="max-w-4xl mx-auto px-4 md:px-8 py-6 space-y-5">
        {!unlocked ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadPending(password);
            }}
            className="max-w-sm mx-auto bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-3"
          >
            <h1 className="text-base font-extrabold text-[#103575]">관리자 비밀번호 확인</h1>
            <p className="text-xs text-slate-500">
              비밀번호는 브라우저 저장소에 남기지 않고 현재 화면 메모리에서만 사용됩니다.
            </p>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="ADMIN_PASSWORD 입력"
              className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm"
            />
            {errorMsg && <p className="text-xs font-bold text-[#D92027]">{errorMsg}</p>}
            <button
              type="submit"
              disabled={loading || !password}
              className="w-full py-3 rounded-xl bg-[#103575] text-white text-sm font-extrabold disabled:bg-slate-400"
            >
              {loading ? '확인 중...' : '검수 화면 입장'}
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-extrabold text-[#103575]">
                검수 대기 <span className="text-[#D92027]">{items.length}건</span>
                <span className="ml-2 text-[11px] font-medium text-slate-500">
                  (이미지 링크는 보안상 60초 후 만료)
                </span>
              </p>
              <button
                type="button"
                onClick={() => loadPending(password)}
                disabled={loading}
                className="px-3.5 py-2 rounded-lg bg-white border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                새로고침 (URL 갱신)
              </button>
            </div>

            {items.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl py-16 text-center text-sm text-slate-500">
                현재 검수 대기 중인 학생증 요청이 없습니다.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {items.map((item) => (
                  <article
                    key={item.id}
                    className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-extrabold text-[#1B56B8]">{item.auth_type}</span>
                      <span className="text-slate-400">
                        {new Date(item.created_at).toLocaleString('ko-KR')}
                      </span>
                    </div>

                    {item.signed_url ? (
                      <img
                        src={item.signed_url}
                        alt="검수 대기 임시 학생증"
                        className="w-full h-64 object-contain rounded-xl border border-slate-200 bg-slate-50"
                      />
                    ) : (
                      <div className="w-full h-48 flex items-center justify-center rounded-xl bg-slate-100 text-xs text-slate-500">
                        임시 이미지 링크를 불러오지 못했습니다. 새로고침해 주세요.
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <div className="flex flex-wrap gap-1">
                        {REJECT_PRESETS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setReasons((prev) => ({ ...prev, [item.id]: preset }))}
                            className="text-[10.5px] font-bold px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700"
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                      <input
                        value={reasons[item.id] || ''}
                        onChange={(e) =>
                          setReasons((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        placeholder="반려 사유 (반려 시 필수)"
                        className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => handleAction(item.id, 'APPROVE')}
                        className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 text-white text-xs font-extrabold"
                      >
                        승인 및 사진 즉시 파기
                      </button>
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => handleAction(item.id, 'REJECT')}
                        className="py-2.5 rounded-xl bg-[#D92027] hover:bg-[#b91c1c] disabled:bg-slate-400 text-white text-xs font-extrabold"
                      >
                        반려 및 사진 즉시 파기
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}