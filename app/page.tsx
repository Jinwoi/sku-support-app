'use client';

import React, { useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import Tesseract from 'tesseract.js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const ADMIN_CODE = 'dhkdeoqkrdlwlsdnslacnfehd';

const BANKS = [
  '카카오뱅크', '토스뱅크', '케이뱅크', '국민은행', '신한은행', '우리은행',
  '하나은행', '농협은행', '기업은행', 'SC제일은행', '한국씨티은행',
  'iM뱅크(대구)', '부산은행', '경남은행', '광주은행', '전북은행', '제주은행',
  '수협은행', '새마을금고', '신협', '우체국', '산업은행',
];

type PageView =
  | 'home'
  | 'requests'
  | 'write'
  | 'carpool'
  | 'prepay'
  | 'login'
  | 'verify_student'
  | 'verify_alumni'
  | 'account'
  | 'guide'
  | 'terms';

export default function HomePage() {
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [requests, setRequests] = useState<any[]>([]);
  const [carpools, setCarpools] = useState<any[]>([]);
  const [view, setView] = useState<PageView>('home');

  // 로그인 / 관리자 코드 입력
  const [adminInput, setAdminInput] = useState('');

  // OCR 인증 상태
  const [stuName, setStuName] = useState('');
  const [stuNumber, setStuNumber] = useState('');
  const [stuFile, setStuFile] = useState<File | null>(null);
  const [ocrStatus, setOcrStatus] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // 교통비 지원 요청 작성 상태
  const [transport, setTransport] = useState('버스');
  const [routeText, setRouteText] = useState('');
  const [fare, setFare] = useState('');
  const [bankName, setBankName] = useState('카카오뱅크');
  const [accountNumber, setAccountNumber] = useState('');
  const [writeMsg, setWriteMsg] = useState('');

  // 카풀 전용 상태
  const [carpoolTab, setCarpoolTab] = useState<'ALL' | 'NEED_RIDE' | 'OFFER_RIDE'>('ALL');
  const [cpFormType, setCpFormType] = useState<null | 'NEED_RIDE' | 'OFFER_RIDE'>(null);
  const [cpDepart, setCpDepart] = useState('');
  const [cpDest, setCpDest] = useState('성결대학교');
  const [cpTime, setCpTime] = useState('');
  const [cpMsg, setCpMsg] = useState('');

  useEffect(() => {
    fetchRequests();
    fetchCarpools();

    supabase.auth.getUser().then(async ({ data }) => {
      if (data.user) {
        setUser(data.user);
        const { data: prof } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', data.user.id)
          .single();

        if (prof) {
          setProfile(prof);
          if (prof.is_verified && !sessionStorage.getItem('sku_guide_shown')) {
            setView('guide');
            sessionStorage.setItem('sku_guide_shown', '1');
          }
        }

        if (!prof?.is_verified) {
          const email = (data.user.email || '').toLowerCase();
          if (email.endsWith('@sungkyul.ac.kr')) {
            setView('verify_student');
          } else {
            setView('verify_alumni');
          }
        }
      }
    });
  }, []);

  async function fetchRequests() {
    const { data } = await supabase
      .from('requests')
      .select('*')
      .order('created_at', { ascending: false });
    if (data) setRequests(data);
  }

  async function fetchCarpools() {
    const { data } = await supabase
      .from('carpools')
      .select('*')
      .order('created_at', { ascending: false });
    if (data) setCarpools(data);
  }

  function enterAdminMode() {
    setUser({ id: 'admin', email: '관리자 모드 (ADMIN)', isAdmin: true });
    setProfile({ name: '총관리자', role: 'ADMIN', is_verified: true });
    setAdminInput('');
    setView('home');
    alert('관리자 모드로 전환되었습니다.');
  }

  async function handleGoogleLogin() {
    if (adminInput.trim() === ADMIN_CODE) {
      enterAdminMode();
      return;
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    if (error) alert('구글 로그인 오류: ' + error.message);
  }

  async function handleLogout() {
    if (!user?.isAdmin) {
      await supabase.auth.signOut();
    }
    setUser(null);
    setProfile(null);
    sessionStorage.removeItem('sku_guide_shown');
    setView('home');
    alert('로그아웃 되었습니다.');
  }

  async function handleVerifyDocument(type: 'student' | 'alumni') {
    if (!stuFile) {
      alert(type === 'student' ? '모바일 ID 사진을 첨부해 주세요.' : '졸업증명서 사진을 첨부해 주세요.');
      return;
    }
    if (type === 'student' && (!stuName.trim() || stuNumber.trim().length < 7)) {
      alert('성명과 학번(8자리)을 정확히 입력해 주세요.');
      return;
    }

    setIsLoading(true);
    setOcrStatus(type === 'student' ? '모바일 ID 판독 중...' : '졸업증명서 판독 중...');
    try {
      const result = await Tesseract.recognize(stuFile, 'kor+eng');
      const text = (result.data.text || '').replace(/\s+/g, '');
      const hasSchool =
        text.includes('성결') ||
        text.toUpperCase().includes('SUNGKYUL') ||
        text.toUpperCase().includes('SKU');

      if (type === 'student') {
        const hasMatch = text.includes(stuNumber.trim()) || text.includes(stuName.trim());
        if (!hasSchool || !hasMatch) {
          setOcrStatus('✗ 성결대학교 모바일 ID 문구가 확인되지 않았습니다.');
          setIsLoading(false);
          return;
        }
      } else {
        const hasGrad = text.includes('졸업') || text.includes('학사') || text.includes('증명');
        if (!hasSchool || !hasGrad) {
          setOcrStatus('✗ 성결대학교 졸업증명서 문구가 확인되지 않았습니다.');
          setIsLoading(false);
          return;
        }
      }

      if (user && !user.isAdmin) {
        const finalName = stuName.trim() || user.user_metadata?.full_name || '회원';
        const { error } = await supabase.from('profiles').upsert({
          id: user.id,
          email: user.email,
          name: finalName,
          role: type === 'student' ? 'STUDENT' : 'ALUMNI',
          is_verified: true,
        });
        if (error) throw error;
        setProfile({ name: finalName, role: type === 'student' ? 'STUDENT' : 'ALUMNI', is_verified: true });
      }

      setOcrStatus('✓ 인증이 완료되었습니다!');
      setStuFile(null);
      setView('guide');
    } catch (err: any) {
      alert('인증 오류: ' + (err.message || '잠시 후 다시 시도해 주세요.'));
    } finally {
      setIsLoading(false);
    }
  }

  async function handleCreateRequest() {
    if (!user) {
      alert('로그인 후 이용해 주세요.');
      setView('login');
      return;
    }
    const fareNum = Number(fare);
    if (!routeText.trim() || !fareNum || fareNum < 1000 || fareNum > 200000 || !accountNumber.trim()) {
      alert('이동 경로, 예상 교통비(1,000~200,000원), 계좌번호를 모두 정확히 입력해 주세요.');
      return;
    }

    setIsLoading(true);
    try {
      const { error } = await supabase.from('requests').insert({
        user_id: user.id,
        author_name: profile?.name || user.email || '재학생',
        transport,
        route: routeText.trim(),
        fare: fareNum,
        bank_name: bankName,
        account_number: accountNumber.trim(),
        message: writeMsg.trim(),
        status: 'OPEN',
      });
      if (error) throw error;

      alert('교통비 지원 요청이 등록되었습니다!');
      setRouteText('');
      setFare('');
      setAccountNumber('');
      setWriteMsg('');
      fetchRequests();
      setView('requests');
    } catch (err: any) {
      alert('등록 오류: ' + (err.message || '잠시 후 다시 시도해 주세요.'));
    } finally {
      setIsLoading(false);
    }
  }

  async function handleCreateCarpool() {
    if (!user) {
      alert('로그인 후 카풀을 이용할 수 있습니다.');
      setView('login');
      return;
    }
    if (!cpDepart.trim() || !cpDest.trim() || !cpFormType) {
      alert('출발지와 도착지를 모두 입력해 주세요.');
      return;
    }

    setIsLoading(true);
    try {
      const { error } = await supabase.from('carpools').insert({
        user_id: user.id,
        author_name: profile?.name || user.email || '회원',
        role: cpFormType === 'OFFER_RIDE' ? 'ALUMNI' : 'STUDENT',
        carpool_type: cpFormType,
        departure: cpDepart.trim(),
        destination: cpDest.trim(),
        depart_time: cpTime.trim() || '시간 협의',
        message: cpMsg.trim(),
        status: 'OPEN',
      });
      if (error) throw error;

      alert(
        cpFormType === 'OFFER_RIDE'
          ? '태워 주기(졸업생) 글이 등록되었습니다!'
          : '동승 희망(재학생) 글이 등록되었습니다!'
      );
      setCpDepart('');
      setCpDest('성결대학교');
      setCpTime('');
      setCpMsg('');
      setCpFormType(null);
      fetchCarpools();
    } catch (err: any) {
      alert('카풀 등록 오류: ' + (err.message || '잠시 후 다시 시도해 주세요.'));
    } finally {
      setIsLoading(false);
    }
  }

  async function handleMatchCarpool(item: any) {
    if (!user) {
      alert('로그인 후 매칭할 수 있습니다.');
      setView('login');
      return;
    }
    if (item.user_id === user.id) {
      alert('본인이 작성한 글에는 매칭할 수 없습니다.');
      return;
    }

    try {
      const { error } = await supabase
        .from('carpools')
        .update({
          status: 'MATCHED',
          matched_by: profile?.name || user.email || '회원',
        })
        .eq('id', item.id);
      if (error) throw error;

      alert('카풀 매칭이 완료되었습니다! (무료 동승 원칙 준수)');
      fetchCarpools();
    } catch (err: any) {
      alert('매칭 오류: ' + (err.message || '잠시 후 다시 시도해 주세요.'));
    }
  }

  const filteredCarpools = carpools.filter((c) =>
    carpoolTab === 'ALL' ? true : c.carpool_type === carpoolTab
  );

  const totalDelivered = requests
    .filter((r) => r.status === 'DONE')
    .reduce((sum, r) => sum + Number(r.fare || 0), 0);
  const doneCount = requests.filter((r) => r.status === 'DONE').length;
  const goalAmount = 5000000;
  const progressPct = Math.min(100, Math.round((totalDelivered / goalAmount) * 100));

  return (
    <div className="min-h-screen bg-[#f3f5fa] text-slate-900 flex justify-center">
      <div className="w-full max-w-[460px] bg-white min-h-screen shadow-xl relative pb-24">
        {/* 상단 헤더 */}
        <header className="sticky top-0 z-30 bg-[#1B4EA3] text-white px-4 py-3 flex items-center justify-between shadow-sm">
          <button onClick={() => setView('home')} className="flex items-center gap-2 text-left">
            <img
              src="/sku-logo.png"
              alt="성결대학교 로고"
              className="w-8 h-8 rounded-full bg-white object-contain p-0.5"
            />
            <div className="flex items-center gap-1.5">
              <span className="font-extrabold text-[15px] tracking-tight">성결대학교</span>
              <span className="text-white/60 text-xs">|</span>
              <span className="text-[12px] font-medium text-white/95">학생총회 지원</span>
              <span className="bg-[#FFD117] text-[#103575] text-[10px] font-extrabold px-1.5 py-0.5 rounded">
                재학생 운영
              </span>
            </div>
          </button>

          <button
            onClick={() => setView(user ? 'account' : 'login')}
            className="text-xs font-bold border border-white/70 bg-white/10 hover:bg-white/20 text-white px-3.5 py-1.5 rounded-full transition"
          >
            {user ? (user.isAdmin ? '관리자' : '내 계정') : '로그인'}
          </button>
        </header>

        {/* ===== 1. 홈(메인) 페이지 ===== */}
        {view === 'home' && (
          <>
            <section className="relative bg-gradient-to-b from-[#17428F] to-[#1D54B5] text-white px-5 pt-7 pb-8 overflow-hidden">
              <img
                src="/sku-logo.png"
                alt=""
                className="pointer-events-none select-none absolute -right-10 -top-6 w-64 h-64 opacity-10 object-contain"
              />
              <div className="relative z-10">
                <h1 className="text-[38px] font-black tracking-[0.14em] yeongam-shimmer">
                  靈岩聖潔
                </h1>
                <p className="mt-1 text-[15px] font-semibold text-white/95">
                  성결대학교 학생총회 교통비 지원 플랫폼
                </p>

                <div className="mt-6 rounded-2xl bg-white/12 backdrop-blur-sm border border-white/20 p-4">
                  <p className="text-xs text-white/85">
                    지금까지 <strong className="text-white">{doneCount}건</strong>이 전달됐습니다.
                  </p>
                  <div className="mt-2 flex items-baseline gap-1">
                    <span className="text-[34px] font-black tracking-tight text-white">
                      {totalDelivered.toLocaleString()}
                    </span>
                    <span className="text-sm font-bold text-white/90">원</span>
                  </div>
                  <div className="mt-4 w-full h-2 rounded-full bg-white/20 overflow-hidden">
                    <div
                      className="h-full bg-[#FFD117] rounded-full transition-all"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  <div className="mt-2 flex justify-between text-xs font-semibold">
                    <span className="text-white/80">목표 {goalAmount.toLocaleString()}원</span>
                    <span className="text-[#FFD117]">{progressPct}% 달성</span>
                  </div>
                </div>
              </div>
            </section>

            <main className="px-4 -mt-3 relative z-20 space-y-3.5 pb-6">
              <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-700">
                    함께하는 <strong className="text-[#103575]">聖潔人</strong>
                  </span>
                  <span className="text-[11px] font-bold text-[#1B56B8] bg-blue-50 px-2 py-0.5 rounded-full">
                    실시간
                  </span>
                </div>
                <div className="mt-1.5 flex items-baseline gap-1">
                  <span className="text-[30px] font-black text-[#103575]">{requests.length}</span>
                  <span className="text-sm font-bold text-slate-700">명</span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  재학생 {requests.length}명 · 선배 {doneCount}명 · 카풀 {carpools.length}건
                </p>
              </div>

              <button
                onClick={() => setView(user ? 'write' : 'login')}
                className="w-full text-left rounded-2xl bg-[#1D54B5] hover:bg-[#17428F] text-white p-5 shadow-md transition"
              >
                <p className="text-[17px] font-extrabold text-white">교통비 지원 신청</p>
                <p className="text-xs text-white/85 mt-1">
                  Google 로그인 · 재학생 인증 후 요청글 등록
                </p>
              </button>

              <button
                onClick={() => setView('requests')}
                className="w-full text-left rounded-2xl bg-white hover:bg-slate-50 text-slate-900 p-5 border border-slate-200 shadow-sm transition"
              >
                <p className="text-[17px] font-extrabold text-[#103575]">지원 요청 목록 보기</p>
                <p className="text-xs text-slate-500 mt-1">
                  후배들의 이동 경로와 예상 교통비 확인 · 1:1 매칭
                </p>
              </button>

              <button
                onClick={() => setView('guide')}
                className="w-full text-left rounded-2xl bg-amber-50 hover:bg-amber-100 text-slate-900 p-4 border border-amber-200 flex items-center justify-between transition"
              >
                <div>
                  <p className="text-sm font-extrabold text-amber-900 flex items-center gap-1.5">
                    <svg className="w-4 h-4 text-amber-700 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
                      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
                    </svg>
                    로그인 방법 · 사용법 가이드
                  </p>
                  <p className="text-xs text-amber-800/80 mt-0.5">
                    재학생·졸업생 인증 절차와 카풀·후원 방법 안내
                  </p>
                </div>
                <span className="text-amber-700 font-bold text-sm">보기</span>
              </button>

              <div className="pt-4 pb-2 text-center space-y-1">
                <button
                  onClick={() => setView('terms')}
                  className="text-[11px] text-slate-400 hover:text-slate-600 underline underline-offset-2 transition"
                >
                  이용약관 (제1조 ~ 제21조)
                </button>
                <p className="text-[10px] text-slate-300">
                  靈岩聖潔 · 성결대학교 학생총회 비영리 지원 플랫폼
                </p>
              </div>
            </main>
          </>
        )}

        {/* ===== 2. 지원 요청 목록 전용 페이지 ===== */}
        {view === 'requests' && (
          <main className="p-5 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h2 className="text-lg font-extrabold text-[#103575]">지원 요청 목록</h2>
                <p className="text-xs text-slate-500">총 {requests.length}건의 교통비 지원 요청</p>
              </div>
              <button
                onClick={() => setView(user ? 'write' : 'login')}
                className="px-3.5 py-2 rounded-xl bg-[#1B56B8] text-white text-xs font-bold"
              >
                + 신청하기
              </button>
            </div>

            {requests.length === 0 ? (
              <div className="py-16 text-center text-sm text-slate-500 bg-slate-50 rounded-2xl border border-slate-200">
                아직 등록된 교통비 지원 요청이 없습니다.
              </div>
            ) : (
              <div className="space-y-3">
                {requests.map((r) => (
                  <div key={r.id} className="border border-slate-200 rounded-2xl p-4 bg-white shadow-sm space-y-1">
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-extrabold text-[#1B56B8] bg-blue-50 px-2 py-0.5 rounded-full">
                        {r.transport}
                      </span>
                      <span className="text-base font-black text-[#103575]">
                        {Number(r.fare).toLocaleString()}원
                      </span>
                    </div>
                    <p className="text-sm font-bold text-slate-900 pt-1">{r.route}</p>
                    {r.message && <p className="text-xs text-slate-600">{r.message}</p>}
                    <p className="text-[11px] text-slate-400 pt-1">작성자: {r.author_name}</p>
                  </div>
                ))}
              </div>
            )}
          </main>
        )}

        {/* ===== 3. 교통비 지원 요청 작성 전용 페이지 ===== */}
        {view === 'write' && (
          <main className="p-5 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="text-lg font-extrabold text-[#103575]">교통비 지원 요청 작성</h2>
              <button onClick={() => setView('home')} className="text-xs font-bold text-slate-500">
                ← 돌아가기
              </button>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {['버스', '지하철', '비행기', '택시'].map((t) => (
                <button
                  key={t}
                  onClick={() => setTransport(t)}
                  className={`py-2.5 rounded-xl text-xs font-bold border transition ${
                    transport === t
                      ? 'bg-[#103575] text-white border-[#103575]'
                      : 'bg-white text-slate-800 border-slate-300'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <input
              value={routeText}
              onChange={(e) => setRouteText(e.target.value)}
              placeholder="이동 경로 (예: 서울역 ~ 성결대학교)"
              className="w-full border border-slate-300 rounded-xl px-3.5 py-3 text-sm text-slate-900 bg-white placeholder:text-slate-400"
            />
            <input
              type="number"
              value={fare}
              onChange={(e) => setFare(e.target.value)}
              placeholder="예상 교통비 (1,000 ~ 200,000원)"
              className="w-full border border-slate-300 rounded-xl px-3.5 py-3 text-sm text-slate-900 bg-white placeholder:text-slate-400"
            />
            <div className="grid grid-cols-3 gap-2">
              <select
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                className="border border-slate-300 rounded-xl px-2 py-2.5 text-xs text-slate-900 bg-white"
              >
                {BANKS.map((b) => (
                  <option key={b} value={b} className="text-slate-900 bg-white">
                    {b}
                  </option>
                ))}
              </select>
              <input
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder="본인 명의 계좌번호"
                className="col-span-2 border border-slate-300 rounded-xl px-3 py-2.5 text-xs text-slate-900 bg-white placeholder:text-slate-400"
              />
            </div>
            <textarea
              value={writeMsg}
              onChange={(e) => setWriteMsg(e.target.value)}
              rows={4}
              placeholder="요청 메시지를 작성해 주세요."
              className="w-full border border-slate-300 rounded-xl px-3.5 py-3 text-sm text-slate-900 bg-white placeholder:text-slate-400"
            />
            <button
              disabled={isLoading}
              onClick={handleCreateRequest}
              className="w-full py-3.5 rounded-xl bg-[#D92027] hover:bg-[#b91c1c] text-white text-sm font-extrabold"
            >
              {isLoading ? '등록 중...' : '지원 요청 등록하기'}
            </button>
          </main>
        )}

        {/* ===== 4. 무료 카풀(태워 주기) 전용 페이지 (재학생·졸업생 버튼 분리) ===== */}
        {view === 'carpool' && (
          <main className="p-5 space-y-4">
            <div className="border-b pb-3">
              <h2 className="text-lg font-extrabold text-[#103575]">무료 카풀 (태워 주기)</h2>
              <p className="text-xs text-slate-500 mt-1">
                재학생은 동승 희망 구간을, 졸업생은 태워 줄 구간을 등록하고 서로 매칭할 수 있습니다.
              </p>
            </div>

            {/* 재학생 / 졸업생 등록 버튼 명확히 분리 */}
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => {
                  if (!user) { setView('login'); return; }
                  setCpFormType(cpFormType === 'NEED_RIDE' ? null : 'NEED_RIDE');
                }}
                className={`py-3 rounded-xl text-xs font-extrabold border transition ${
                  cpFormType === 'NEED_RIDE'
                    ? 'bg-[#1B56B8] text-white border-[#1B56B8]'
                    : 'bg-blue-50 text-[#1B56B8] border-blue-200'
                }`}
              >
                + 동승 희망 (재학생)
              </button>
              <button
                onClick={() => {
                  if (!user) { setView('login'); return; }
                  setCpFormType(cpFormType === 'OFFER_RIDE' ? null : 'OFFER_RIDE');
                }}
                className={`py-3 rounded-xl text-xs font-extrabold border transition ${
                  cpFormType === 'OFFER_RIDE'
                    ? 'bg-[#D92027] text-white border-[#D92027]'
                    : 'bg-red-50 text-[#D92027] border-red-200'
                }`}
              >
                + 태워 주기 (졸업생)
              </button>
            </div>

            {cpFormType && (
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2.5">
                <div className="flex justify-between items-center">
                  <p className="text-xs font-extrabold text-[#103575]">
                    {cpFormType === 'OFFER_RIDE' ? '졸업생 태워 주기 등록' : '재학생 동승 희망 등록'}
                  </p>
                  <button onClick={() => setCpFormType(null)} className="text-xs text-slate-400">닫기</button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={cpDepart}
                    onChange={(e) => setCpDepart(e.target.value)}
                    placeholder="출발지 (예: 강남역)"
                    className="border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 bg-white placeholder:text-slate-400"
                  />
                  <input
                    value={cpDest}
                    onChange={(e) => setCpDest(e.target.value)}
                    placeholder="도착지 (예: 성결대)"
                    className="border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 bg-white placeholder:text-slate-400"
                  />
                </div>
                <input
                  value={cpTime}
                  onChange={(e) => setCpTime(e.target.value)}
                  placeholder="희망 시간 (예: 오후 5시 30분 출발)"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 bg-white placeholder:text-slate-400"
                />
                <input
                  value={cpMsg}
                  onChange={(e) => setCpMsg(e.target.value)}
                  placeholder="한마디 (예: 최대 2명 탑승 가능)"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 bg-white placeholder:text-slate-400"
                />
                <button
                  disabled={isLoading}
                  onClick={handleCreateCarpool}
                  className="w-full py-2.5 rounded-xl bg-[#103575] text-white text-xs font-extrabold"
                >
                  {isLoading ? '등록 중...' : '등록하기'}
                </button>
              </div>
            )}

            {/* 필터 탭 */}
            <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl">
              {[
                { id: 'ALL', label: '전체' },
                { id: 'NEED_RIDE', label: '동승 희망' },
                { id: 'OFFER_RIDE', label: '태워 주기' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setCarpoolTab(t.id as any)}
                  className={`py-2 rounded-lg text-xs font-bold transition ${
                    carpoolTab === t.id ? 'bg-white text-[#103575] shadow-sm' : 'text-slate-500'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {filteredCarpools.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500 bg-slate-50 rounded-2xl border border-slate-200">
                등록된 카풀 글이 없습니다.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredCarpools.map((c) => (
                  <div key={c.id} className="border border-slate-200 rounded-2xl p-4 bg-white shadow-sm space-y-1.5">
                    <div className="flex justify-between items-center">
                      <span
                        className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                          c.carpool_type === 'OFFER_RIDE'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-blue-100 text-[#1B56B8]'
                        }`}
                      >
                        {c.carpool_type === 'OFFER_RIDE' ? '태워 주기(졸업생)' : '동승 희망(재학생)'}
                      </span>
                      <span className="text-[11px] font-bold text-slate-500">{c.depart_time}</span>
                    </div>
                    <p className="text-sm font-bold text-slate-900">
                      {c.departure} → {c.destination}
                    </p>
                    {c.message && <p className="text-xs text-slate-600">{c.message}</p>}
                    <div className="pt-1 flex justify-between items-center">
                      <span className="text-[11px] text-slate-500">작성: {c.author_name}</span>
                      {c.status === 'MATCHED' ? (
                        <span className="text-[11px] font-bold text-emerald-700">
                          매칭 완료 ({c.matched_by})
                        </span>
                      ) : (
                        <button
                          onClick={() => handleMatchCarpool(c)}
                          className="px-3.5 py-1.5 rounded-lg bg-[#1B56B8] text-white text-[11px] font-bold"
                        >
                          매칭하기
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </main>
        )}

        {/* ===== 5. 선결제 전용 페이지 ===== */}
        {view === 'prepay' && (
          <main className="p-5 space-y-4">
            <div className="border-b pb-3">
              <h2 className="text-lg font-extrabold text-[#103575]">선결제 후원</h2>
              <p className="text-xs text-slate-500 mt-1">
                학생총회 참석 후배들을 위한 인근 카페·식당 선결제 공유 페이지입니다.
              </p>
            </div>
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-2 text-xs text-amber-900 leading-relaxed">
              <p className="font-extrabold text-sm">이용 안내</p>
              <p>• 운영자는 후원금을 직접 보관하지 않는 비영리 연결 플랫폼입니다.</p>
              <p>• 선결제 후원을 희망하는 졸업생(선배)께서는 매장에 직접 결제 후 인증 정보를 공유해 주세요.</p>
              <p>• 제휴 매장 목록은 학생총회 일정에 맞춰 순차 공개됩니다.</p>
            </div>
          </main>
        )}

        {/* ===== 6. 로그인 전용 페이지 ===== */}
        {view === 'login' && (
          <main className="p-5 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="text-lg font-extrabold text-[#103575]">로그인</h2>
              <button onClick={() => setView('home')} className="text-xs font-bold text-slate-500">
                ← 홈으로
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Google 계정으로 로그인한 뒤, 계정 유형에 따라 <strong>재학생(모바일 ID)</strong> 또는{' '}
              <strong>졸업생(졸업증명서)</strong> 인증을 진행합니다.
            </p>
            <button
              onClick={handleGoogleLogin}
              className="w-full py-4 rounded-2xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm transition"
            >
              Google 계정으로 계속하기
            </button>
            <p className="text-[11px] text-slate-500 text-center">
              재학생은 <strong>@sungkyul.ac.kr</strong> 계정으로 로그인해 주세요.
            </p>
            <div className="pt-4 border-t border-slate-100">
              <input
                value={adminInput}
                onChange={(e) => setAdminInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && adminInput.trim() === ADMIN_CODE) enterAdminMode(); }}
                placeholder="관리자 코드 (일반 이용자 입력 불필요)"
                className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-xs text-slate-900 bg-white placeholder:text-slate-400"
              />
            </div>
          </main>
        )}

        {/* ===== 7. 재학생/졸업생 OCR 인증 전용 페이지 ===== */}
        {view === 'verify_student' && (
          <main className="p-5 space-y-4">
            <h2 className="text-lg font-extrabold text-[#103575] border-b pb-3">재학생 인증 (모바일 ID)</h2>
            <p className="text-xs text-slate-600">로그인 계정: <strong>{user?.email}</strong></p>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={stuName}
                onChange={(e) => setStuName(e.target.value)}
                placeholder="성명"
                className="border border-slate-300 rounded-xl px-3 py-2.5 text-sm text-slate-900 bg-white placeholder:text-slate-400"
              />
              <input
                value={stuNumber}
                onChange={(e) => setStuNumber(e.target.value)}
                placeholder="학번 8자리"
                className="border border-slate-300 rounded-xl px-3 py-2.5 text-sm text-slate-900 bg-white placeholder:text-slate-400"
              />
            </div>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setStuFile(e.target.files?.[0] || null)}
              className="w-full text-xs text-slate-900 bg-white border border-dashed border-[#1B56B8] rounded-xl p-3"
            />
            {ocrStatus && <p className="text-xs font-bold text-[#1B56B8]">{ocrStatus}</p>}
            <button
              disabled={isLoading}
              onClick={() => handleVerifyDocument('student')}
              className="w-full py-3.5 rounded-xl bg-[#1B56B8] text-white text-sm font-extrabold"
            >
              {isLoading ? '판독 중...' : '모바일 ID 판독 및 인증 완료'}
            </button>
          </main>
        )}

        {view === 'verify_alumni' && (
          <main className="p-5 space-y-4">
            <h2 className="text-lg font-extrabold text-[#991B1B] border-b pb-3">졸업생 인증 (졸업증명서)</h2>
            <p className="text-xs text-slate-600">로그인 계정: <strong>{user?.email}</strong></p>
            <input
              value={stuName}
              onChange={(e) => setStuName(e.target.value)}
              placeholder="성명 (선택)"
              className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm text-slate-900 bg-white placeholder:text-slate-400"
            />
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setStuFile(e.target.files?.[0] || null)}
              className="w-full text-xs text-slate-900 bg-white border border-dashed border-[#D92027] rounded-xl p-3"
            />
            {ocrStatus && <p className="text-xs font-bold text-[#D92027]">{ocrStatus}</p>}
            <button
              disabled={isLoading}
              onClick={() => handleVerifyDocument('alumni')}
              className="w-full py-3.5 rounded-xl bg-[#D92027] text-white text-sm font-extrabold"
            >
              {isLoading ? '판독 중...' : '졸업증명서 판독 및 인증 완료'}
            </button>
          </main>
        )}

        {/* ===== 8. 내 계정 전용 페이지 ===== */}
        {view === 'account' && (
          <main className="p-5 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="text-lg font-extrabold text-[#103575]">내 계정</h2>
              <button onClick={() => setView('home')} className="text-xs font-bold text-slate-500">
                ← 홈으로
              </button>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-sm text-slate-800 space-y-2">
              <p><strong>이름:</strong> {profile?.name || '미설정'}</p>
              <p><strong>이메일:</strong> {user?.email}</p>
              <p><strong>권한:</strong> {profile?.role || 'USER'}</p>
              <p><strong>인증 상태:</strong> {profile?.is_verified ? '인증 완료' : '미인증'}</p>
            </div>
            <button
              onClick={() => setView('guide')}
              className="w-full py-3 rounded-xl bg-amber-100 text-amber-900 text-sm font-bold"
            >
              사용법 가이드 보기
            </button>
            <button
              onClick={() => setView('terms')}
              className="w-full py-3 rounded-xl bg-slate-100 text-slate-800 text-sm font-bold"
            >
              이용약관 보기
            </button>
            <button
              onClick={handleLogout}
              className="w-full py-3 rounded-xl bg-slate-800 text-white text-sm font-bold"
            >
              로그아웃
            </button>
          </main>
        )}

        {/* ===== 9. 사용법 가이드 전용 페이지 ===== */}
        {view === 'guide' && (
          <main className="p-5 space-y-3.5">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="text-lg font-extrabold text-[#103575]">로그인 방법 · 사용법 가이드</h2>
              <button onClick={() => setView('home')} className="text-xs font-bold text-slate-500">
                ← 홈으로
              </button>
            </div>
            <div className="bg-blue-50 p-4 rounded-2xl text-xs text-slate-700 leading-relaxed space-y-1.5">
              <p className="font-extrabold text-[#103575] text-sm">Step 1. Google 로그인 및 본인 인증</p>
              <p>• <strong>재학생:</strong> 상단 [로그인] → <strong>@sungkyul.ac.kr</strong> 계정 로그인 → 모바일 ID 사진 업로드</p>
              <p>• <strong>졸업생(선배):</strong> 일반 Google 계정 로그인 → 졸업증명서 사진 업로드</p>
            </div>
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-xs text-slate-700 leading-relaxed space-y-1.5">
              <p className="font-extrabold text-slate-900 text-sm">Step 2. 교통비 지원 신청 (재학생)</p>
              <p>• 홈 화면의 <strong>[교통비 지원 신청]</strong> 클릭 → 이동 경로, 예상 금액(1,000~200,000원), 계좌 입력 후 등록</p>
            </div>
            <div className="bg-amber-50 p-4 rounded-2xl border border-amber-200 text-xs text-slate-700 leading-relaxed space-y-1.5">
              <p className="font-extrabold text-amber-900 text-sm">Step 3. 1:1 후원 및 카풀 매칭</p>
              <p>• 하단 <strong>[후원 목록]</strong>에서 교통비 지원 요청 확인</p>
              <p>• 하단 <strong>[태워 주기]</strong>에서 재학생(동승 희망) / 졸업생(태워 주기) 등록 및 매칭</p>
            </div>
          </main>
        )}

        {/* ===== 10. 이용약관 전용 페이지 ===== */}
        {view === 'terms' && (
          <main className="p-5 space-y-3">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="text-lg font-extrabold text-[#103575]">이용약관 (제1조 ~ 제21조)</h2>
              <button onClick={() => setView('home')} className="text-xs font-bold text-slate-500">
                ← 홈으로
              </button>
            </div>
            <div className="text-[12px] text-slate-700 leading-relaxed space-y-2.5">
              <p><strong>제1조(목적)</strong> 본 약관은 성결대학교 학생총회 참석을 위한 재학생 교통비 지원 및 선후배 간 1:1 매칭 플랫폼 ‘靈岩聖潔’(이하 ‘서비스’)의 이용 조건과 절차를 규정함을 목적으로 합니다.</p>
              <p><strong>제2조(용어의 정의)</strong> ① ‘재학생’은 성결대학교 소속으로 본인 인증을 마친 이용자입니다. ② ‘졸업생(선배)’은 동문 인증을 마친 후원 참여자입니다. ③ ‘매칭’은 지원 요청과 후원 의사가 연결된 상태를 말합니다.</p>
              <p><strong>제3조(운영자의 지위)</strong> 운영자는 비영리·자율 운영 주체로서 후원금을 보관·예치·중개하지 않으며, 이용자 간 직접 송금 정보만 안전하게 연결합니다(전자금융거래법 준수).</p>
              <p><strong>제4조(약관의 효력 및 변경)</strong> 본 약관은 서비스 화면에 게시함으로써 효력이 발생하며, 관련 법령 위반이 없는 범위 내에서 변경 시 사전 공지합니다.</p>
              <p><strong>제5조(서비스의 제공)</strong> 서비스는 교통비 지원 요청 등록, 1:1 매칭, 무료 동승(카풀) 안내, 도착 인증 및 감사 인사 게시 기능을 제공합니다.</p>
              <p><strong>제6조(서비스의 중단)</strong> 시스템 점검, 서버 장애, 학생총회 종료 등 불가피한 사유가 있는 경우 서비스 제공이 일시 중단될 수 있습니다.</p>
              <p><strong>제7조(구성원 인증)</strong> 재학생은 성결대학교 구글 계정(@sungkyul.ac.kr) 및 모바일 ID 판독을 통해, 졸업생은 일반 Google 계정 및 동문 인증을 통해 가입할 수 있습니다.</p>
              <p><strong>제8조(지원 요청의 한도)</strong> 교통비 지원 요청 금액은 실제 이동 경로에 근거한 1,000원 이상 200,000원 이하의 범위 내에서 작성해야 합니다.</p>
              <p><strong>제9조(송금과 입금 확인)</strong> 매칭이 성사되면 학생의 계좌 정보는 후원자에게 5분간만 제한적으로 공개되며, 후원자는 해당 금액을 직접 송금합니다.</p>
              <p><strong>제10조(중복 매칭 방지)</strong> 하나의 지원 요청에는 한 명의 후원자만 1:1로 매칭되며, 매칭 진행 중에는 다른 이용자의 중복 선택이 제한됩니다.</p>
              <p><strong>제11조(도착 인증 및 감사 인사)</strong> 지원을 받은 재학생은 학생총회 참석 후 정당한 사유가 없는 한 도착 인증 또는 감사 인사를 남길 수 있습니다.</p>
              <p><strong>제12조(무료 동승의 원칙)</strong> 동승 지원(카풀)은 순수한 호의에 기반한 무료 동승만을 원칙으로 하며, 어떠한 경우에도 금전적 대가를 요구할 수 없습니다.</p>
              <p><strong>제13조(개인정보의 보호)</strong> 운영자는 최소한의 개인정보만 수집하며, 계좌번호 등 민감 정보는 매칭 목적 외에 노출·제공하지 않습니다.</p>
              <p><strong>제14조(이용자의 의무)</strong> 이용자는 본인의 정확한 정보로만 참여해야 하며, 타인의 명예나 서비스의 신뢰를 훼손하는 행위를 해서는 안 됩니다.</p>
              <p><strong>제15조(금지행위)</strong> 명의·계좌 도용, 학생증·영수증 위변조, 대가성 카풀, 허위 요청 등록, 개인정보 무단 캡처 및 외부 유포 행위를 엄격히 금지합니다.</p>
              <p><strong>제16조(이용 제한 및 조치)</strong> 금지행위가 확인될 경우 운영자는 사전 통보 없이 게시물 삭제, 매칭 취소 및 계정 이용 정지 조치를 취할 수 있습니다.</p>
              <p><strong>제17조(게시물의 관리)</strong> 법령 또는 본 약관에 위배되거나 허위·비방 목적의 게시물은 운영자 직권으로 비공개 또는 삭제될 수 있습니다.</p>
              <p><strong>제18조(면책 조항)</strong> 운영자는 이용자 간 직접 송금 과정에서 발생한 착오 송금, 미송금 또는 동승 중 발생한 사고에 대하여 고의·중과실이 없는 한 책임을 지지 않습니다.</p>
              <p><strong>제19조(분쟁 해결)</strong> 서비스 이용과 관련한 분쟁은 이용자 간 성실한 협의를 우선으로 하며, 필요시 학생사회 내 자율 조정 절차를 따릅니다.</p>
              <p><strong>제20조(준거법)</strong> 본 약관의 해석과 적용은 대한민국 법령을 따릅니다.</p>
              <p><strong>제21조(부칙)</strong> 본 약관은 성결대학교 학생총회 지원 플랫폼 서비스 개시일로부터 시행됩니다.</p>
            </div>
          </main>
        )}

        {/* 하단 탭 바 */}
        <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[460px] bg-white border-t border-slate-200 flex justify-around py-2.5 z-30">
          <button
            onClick={() => setView('requests')}
            className={`flex flex-col items-center gap-1 text-[11px] font-bold transition ${view === 'requests' || view === 'home' ? 'text-[#1B56B8]' : 'text-slate-500'}`}
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 10.5L12 3l9 7.5" />
              <path d="M5 10v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9" />
              <path d="M9 20v-6h6v6" />
            </svg>
            후원 목록
          </button>

          <button
            onClick={() => { setCpFormType(null); setView('carpool'); }}
            className={`flex flex-col items-center gap-1 text-[11px] font-bold transition ${view === 'carpool' ? 'text-[#1B56B8]' : 'text-slate-500'}`}
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 17h14M6 17l-1.5-5L7 7h10l2.5 5L18 17" />
              <circle cx="7.5" cy="17.5" r="1.5" />
              <circle cx="16.5" cy="17.5" r="1.5" />
            </svg>
            태워 주기
          </button>

          <button
            onClick={() => setView('prepay')}
            className={`flex flex-col items-center gap-1 text-[11px] font-bold transition ${view === 'prepay' ? 'text-[#1B56B8]' : 'text-slate-500'}`}
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="8" width="18" height="4" rx="1" />
              <path d="M12 8v13" />
              <path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" />
              <path d="M7.5 8a2.5 2.5 0 0 1 0-5C9 3 12 8 12 8s3-5 4.5-5a2.5 2.5 0 0 1 0 5" />
            </svg>
            선결제
          </button>

          <button
            onClick={() => setView(user ? 'account' : 'login')}
            className={`flex flex-col items-center gap-1 text-[11px] font-bold transition ${view === 'account' || view === 'login' || view === 'terms' || view === 'guide' ? 'text-[#1B56B8]' : 'text-slate-500'}`}
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <path d="M14 2v6h6" />
              <path d="M8 13h8M8 17h5" />
            </svg>
            약관·내 정보
          </button>
        </nav>
      </div>
    </div>
  );
}