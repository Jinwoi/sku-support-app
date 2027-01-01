'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';

export default function VerifyPage() {
  const [email, setEmail] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [emailMsg, setEmailMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [emailLoading, setEmailLoading] = useState(false);
  const [verifiedDone, setVerifiedDone] = useState(false);

  const [showManual, setShowManual] = useState(false);
  const [studentId, setStudentId] = useState('');
  const [idFile, setIdFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [manualMsg, setManualMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [manualLoading, setManualLoading] = useState(false);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [secondsLeft]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  async function handleSendOtp() {
    setEmailMsg(null);
    const trimmed = email.trim().toLowerCase();
    if (!trimmed.endsWith('@sungkyul.ac.kr')) {
      setEmailMsg({ type: 'err', text: '학교 웹메일(@sungkyul.ac.kr)을 입력해 주세요.' });
      return;
    }

    setEmailLoading(true);
    try {
      const res = await fetch('/api/auth/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEmailMsg({ type: 'err', text: data.error || '발송에 실패했습니다.' });
        return;
      }
      setOtpSent(true);
      setOtpCode('');
      setSecondsLeft(300);
      setEmailMsg({
        type: 'ok',
        text: '인증번호를 발송했습니다. 메일이 안 보이면 스팸메일함도 확인해 주세요.',
      });
    } catch {
      setEmailMsg({ type: 'err', text: '네트워크 오류가 발생했습니다.' });
    } finally {
      setEmailLoading(false);
    }
  }

  async function handleVerifyOtp() {
    setEmailMsg(null);
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setEmailMsg({ type: 'err', text: '6자리 숫자 인증번호를 입력해 주세요.' });
      return;
    }

    setEmailLoading(true);
    try {
      const res = await fetch('/api/auth/email/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), code: otpCode.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEmailMsg({ type: 'err', text: data.error || '인증에 실패했습니다.' });
        return;
      }
      setVerifiedDone(true);
      setSecondsLeft(0);
      setEmailMsg({ type: 'ok', text: '재학생 인증이 완료되었습니다!' });
    } catch {
      setEmailMsg({ type: 'err', text: '네트워크 오류가 발생했습니다.' });
    } finally {
      setEmailLoading(false);
    }
  }

  function handleSelectFile(e: React.ChangeEvent<HTMLInputElement>) {
    setManualMsg(null);
    const file = e.target.files?.[0] || null;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    if (!file) {
      setIdFile(null);
      return;
    }
    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      setManualMsg({ type: 'err', text: 'JPG 또는 PNG 이미지 파일만 선택해 주세요.' });
      e.target.value = '';
      setIdFile(null);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setManualMsg({ type: 'err', text: '최대 5MB 이하 이미지만 업로드할 수 있습니다.' });
      e.target.value = '';
      setIdFile(null);
      return;
    }
    setIdFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }

  async function handleSubmitManual() {
    setManualMsg(null);
    if (!/^\d{8,10}$/.test(studentId.trim())) {
      setManualMsg({ type: 'err', text: '학번(숫자 8~10자리)을 정확히 입력해 주세요.' });
      return;
    }
    if (!idFile) {
      setManualMsg({ type: 'err', text: '마스킹 처리된 모바일 학생증 이미지를 첨부해 주세요.' });
      return;
    }

    setManualLoading(true);
    try {
      const fd = new FormData();
      fd.append('studentId', studentId.trim());
      fd.append('file', idFile);

      const res = await fetch('/api/auth/student-id/upload', {
        method: 'POST',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setManualMsg({ type: 'err', text: data.error || '업로드에 실패했습니다.' });
        return;
      }
      setManualMsg({
        type: 'ok',
        text: data.message || '접수 완료되었습니다. 검수 즉시 원본 사진은 영구 삭제됩니다.',
      });
      setStudentId('');
      setIdFile(null);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    } catch {
      setManualMsg({ type: 'err', text: '네트워크 오류가 발생했습니다.' });
    } finally {
      setManualLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f4f7fc] text-slate-900">
      <header className="sticky top-0 z-20 bg-[#1B4EA3] text-white px-4 py-3 flex items-center justify-between shadow-sm">
        <span className="font-extrabold text-[15px]">재학생 신분 인증</span>
        <Link
          href="/"
          className="text-xs font-bold border border-white/60 bg-white/10 px-3 py-1.5 rounded-full"
        >
          ← 홈으로
        </Link>
      </header>

      <main className="max-w-lg mx-auto px-4 py-6 space-y-5">
        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="space-y-1">
            <span className="inline-block text-[10px] font-extrabold bg-blue-100 text-[#1B56B8] px-2 py-0.5 rounded-full">
              권장 · 자동 인증
            </span>
            <h1 className="text-lg font-extrabold text-[#103575]">교내 웹메일 인증</h1>
            <p className="text-xs text-slate-500 leading-relaxed">
              이메일 원문은 절대 저장되지 않으며, 서버에서 암호화 해시값만 중복 확인용으로 보관됩니다.
            </p>
          </div>

          {verifiedDone ? (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-3 text-center">
              <p className="text-sm font-extrabold text-emerald-800">
                ✓ 재학생 본인 인증이 완료되었습니다!
              </p>
              <Link
                href="/"
                className="inline-block w-full py-3 rounded-xl bg-[#1B56B8] text-white text-sm font-extrabold"
              >
                지원 플랫폼으로 이동하기
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">학교 웹메일 주소</label>
                <div className="flex gap-2">
                  <input
                    type="email"
                    inputMode="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="id@sungkyul.ac.kr"
                    disabled={emailLoading}
                    className="flex-1 min-w-0 border border-slate-300 rounded-xl px-3.5 py-3 text-sm bg-white"
                  />
                  <button
                    type="button"
                    disabled={emailLoading}
                    onClick={handleSendOtp}
                    className="px-4 py-3 rounded-xl bg-[#1B56B8] hover:bg-[#103575] disabled:bg-slate-400 text-white text-xs font-extrabold shrink-0 transition"
                  >
                    {otpSent ? '재발송' : '인증번호 발송'}
                  </button>
                </div>
              </div>

              {otpSent && (
                <div className="space-y-2 pt-1 border-t border-slate-100">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-700">6자리 인증번호 입력</span>
                    <span className={`font-black ${secondsLeft <= 60 ? 'text-[#D92027]' : 'text-[#1B56B8]'}`}>
                      {secondsLeft > 0 ? `${mm}:${ss}` : '만료됨'}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="000000"
                      className="flex-1 min-w-0 border border-slate-300 rounded-xl px-3.5 py-3 text-center text-lg font-black tracking-[0.35em] bg-white"
                    />
                    <button
                      type="button"
                      disabled={emailLoading || secondsLeft === 0}
                      onClick={handleVerifyOtp}
                      className="px-5 py-3 rounded-xl bg-[#103575] hover:bg-[#0b2553] disabled:bg-slate-300 text-white text-xs font-extrabold shrink-0"
                    >
                      확인
                    </button>
                  </div>
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 font-semibold">
                    ※ 1~2분 내 메일이 도착하지 않으면 <strong>스팸메일함</strong>도 꼭 확인해 주세요.
                  </p>
                </div>
              )}

              {emailMsg && (
                <p
                  className={`text-xs font-bold leading-snug ${
                    emailMsg.type === 'ok' ? 'text-emerald-700' : 'text-[#D92027]'
                  }`}
                >
                  {emailMsg.text}
                </p>
              )}
            </div>
          )}
        </section>

        <div className="text-center">
          <button
            type="button"
            onClick={() => setShowManual((v) => !v)}
            className="text-xs font-bold text-slate-600 hover:text-[#1B56B8] underline underline-offset-4"
          >
            웹메일 이용이 어려운 신입생/휴학생인가요? 모바일 학생증으로 인증하기
          </button>
        </div>

        {showManual && (
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
            <div className="bg-red-50 border-2 border-[#D92027] rounded-xl p-3.5">
              <p className="text-xs font-extrabold text-[#991B1B] leading-relaxed">
                개인정보 보호를 위해 얼굴 사진, 생년월일(주민번호)은 반드시 가림 처리(마스킹) 후
                업로드해 주세요. 승인 즉시 사진은 영구 삭제됩니다.
              </p>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">학번 (원문 미저장 · 해시만 보관)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={10}
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value.replace(/\D/g, ''))}
                  placeholder="학번 8자리 입력"
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-3 text-sm bg-white"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">
                  모바일 학생증 이미지 (JPG/PNG, 최대 5MB)
                </label>
                <input
                  type="file"
                  accept="image/jpeg,image/png"
                  onChange={handleSelectFile}
                  className="w-full text-xs border border-dashed border-[#D92027] rounded-xl p-3 bg-white"
                />
              </div>

              {previewUrl && (
                <div className="space-y-1">
                  <p className="text-[11px] font-bold text-slate-600">
                    업로드 전 미리보기 (얼굴·생년월일이 잘 가려졌는지 확인하세요)
                  </p>
                  <img
                    src={previewUrl}
                    alt="모바일 학생증 미리보기"
                    className="w-full max-h-64 object-contain rounded-xl border border-slate-200 bg-slate-50"
                  />
                </div>
              )}

              {manualMsg && (
                <p
                  className={`text-xs font-bold leading-snug ${
                    manualMsg.type === 'ok' ? 'text-emerald-700' : 'text-[#D92027]'
                  }`}
                >
                  {manualMsg.text}
                </p>
              )}

              <button
                type="button"
                disabled={manualLoading}
                onClick={handleSubmitManual}
                className="w-full py-3.5 rounded-xl bg-[#D92027] hover:bg-[#b91c1c] disabled:bg-slate-400 text-white text-sm font-extrabold transition"
              >
                {manualLoading ? '업로드 중...' : '수동 인증 검수 요청하기'}
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}