'use client';

import { useEffect, useState } from 'react';
import Tesseract from 'tesseract.js';
import { supabase } from '../lib/supabase';
type SupportRequest = {
  id: string;
  student_id: string;
  transport_types: string[];
  route_text: string;
  estimated_fare: number;
  message: string;
  status: 'OPEN' | 'MATCHED' | 'COMPLETED' | 'CANCELLED';
  created_at: string;
};

type Review = {
  id: string;
  proof_img_url: string;
  thank_you_message: string;
  created_at: string;
};

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<'requests' | 'carpool' | 'prepay' | 'terms'>('requests');
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);

  // 실시간 DB 상태
  const [summary, setSummary] = useState({ total_matched_amount: 0, goal_amount: 5000000, matched_count: 0 });
  const [requests, setRequests] = useState<SupportRequest[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);

  // 모달 상태
  const [modal, setModal] = useState<null | 'select' | 'student' | 'alumni' | 'write' | 'terms'>(null);

  // 재학생 로그인 폼
  const [stuEmail, setStuEmail] = useState('');
  const [stuName, setStuName] = useState('');
  const [stuNumber, setStuNumber] = useState('');
  const [stuFile, setStuFile] = useState<File | null>(null);
  const [ocrStatus, setOcrStatus] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // 졸업생 로그인 폼
  const [aluEmail, setAluEmail] = useState('');

  // 요청글 작성 폼
  const [transports, setTransports] = useState<string[]>([]);
  const [routeText, setRouteText] = useState('');
  const [fare, setFare] = useState('');
  const [bankName, setBankName] = useState('카카오뱅크');
  const [accountNumber, setAccountNumber] = useState('');
  const [writeMsg, setWriteMsg] = useState('');

  useEffect(() => {
    fetchPublicData();
    supabase.auth.getUser().then(async ({ data }) => {
      if (data.user) {
        setUser(data.user);
        const { data: prof } = await supabase.from('profiles').select('*').eq('id', data.user.id).single();
        if (prof) setProfile(prof);
        fetchRequests();
      }
    });
  }, []);

  async function fetchPublicData() {
    const { data: sumData } = await supabase
      .from('funding_summary')
      .select('total_matched_amount, goal_amount, matched_count')
      .eq('id', 1)
      .single();
    if (sumData) setSummary(sumData);

    const { data: revData } = await supabase
      .from('reviews')
      .select('id, proof_img_url, thank_you_message, created_at')
      .order('created_at', { ascending: false });
    if (revData) setReviews(revData);
  }

  async function fetchRequests() {
    const { data } = await supabase
      .from('support_requests')
      .select('id, student_id, transport_types, route_text, estimated_fare, message, status, created_at')
      .eq('status', 'OPEN')
      .order('created_at', { ascending: false });
    if (data) setRequests(data as SupportRequest[]);
  }

  async function handleStudentLogin() {
    const email = stuEmail.trim().toLowerCase();
    if (!email.endsWith('@sungkyul.ac.kr')) {
      alert('재학생은 성결대학교 구글 계정(@sungkyul.ac.kr)만 가능합니다.');
      return;
    }
    if (!stuName.trim() || stuNumber.trim().length < 7 || !stuFile) {
      alert('성명, 학번(8자리), 모바일 ID 사진을 모두 입력해 주세요.');
      return;
    }

    setIsLoading(true);
    setOcrStatus('모바일 ID OCR 텍스트 판독 중... (최초 1회 약 5~10초 소요)');
    try {
      const result = await Tesseract.recognize(stuFile, 'kor+eng');
      const text = (result.data.text || '').replace(/\s+/g, '');
      const hasSchool = text.includes('성결') || text.toUpperCase().includes('SUNGKYUL') || text.toUpperCase().includes('SKU');
      const hasMatch = text.includes(stuNumber.trim()) || text.includes(stuName.trim());

      if (!hasSchool || !hasMatch) {
        setOcrStatus('✗ 성결대학교 모바일 ID 문구가 확인되지 않아 거절되었습니다.');
        setIsLoading(false);
        return;
      }

      setOcrStatus('✓ 모바일 ID 확인 완료! 이메일로 인증 링크를 발송합니다.');
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) throw error;
      alert(`${email} 로 인증 메일을 보냈습니다. 메일함에서 로그인을 완료해 주세요!`);
      setModal(null);
    } catch (err: any) {
      alert(err.message || '인증 중 오류가 발생했습니다.');
    } finally {
      setIsLoading(false);
    }
  }

  async function handleAlumniLogin() {
    const email = aluEmail.trim().toLowerCase();
    if (!email || !email.includes('@')) {
      alert('올바른 일반 이메일을 입력해 주세요.');
      return;
    }
    if (email.endsWith('@sungkyul.ac.kr')) {
      alert('성결대 계정은 [재학생 인증 & 로그인]을 이용해 주세요.');
      return;
    }

    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.origin },
    });
    if (error) {
      alert(error.message);
      return;
    }
    alert(`${email} 로 로그인 메일을 보냈습니다. 메일함에서 확인해 주세요!`);
    setModal(null);
  }

  async function handleCreateRequest() {
    if (!user) {
      alert('로그인 후 작성할 수 있습니다.');
      setModal('select');
      return;
    }
    const numFare = Number(fare);
    if (!routeText.trim() || !numFare || numFare < 1000 || numFare > 200000 || !accountNumber.trim()) {
      alert('경로, 금액(1,000~200,000원), 계좌번호를 정확히 입력해 주세요.');
      return;
    }

    const { error } = await supabase.from('support_requests').insert([
      {
        student_id: user.id,
        transport_types: transports.length ? transports : ['대중교통'],
        route_text: routeText.trim(),
        estimated_fare: numFare,
        bank_name: bankName,
        account_number: accountNumber.trim(),
        account_holder: profile?.name || stuName || '재학생',
        message: writeMsg.trim() || '학생총회 참석 교통비 지원 부탁드립니다.',
      },
    ]);

    if (error) {
      alert('등록 오류: ' + error.message);
      return;
    }
    alert('지원 요청글이 정상 등록되었습니다!');
    setModal(null);
    setRouteText('');
    setFare('');
    setAccountNumber('');
    setWriteMsg('');
    fetchRequests();
  }

  async function handleMatch(req: SupportRequest) {
    if (!user) {
      setModal('select');
      return;
    }
    if (!confirm(`${req.estimated_fare.toLocaleString()}원 지원을 1:1 매칭하시겠습니까?\n확인 시 학생 계좌가 표시됩니다.`)) return;

    const { data, error } = await supabase.rpc('match_and_get_account', { p_request_id: req.id });
    if (error) {
      alert(error.message);
      return;
    }
    const acc = data?.[0];
    alert(`[매칭 완료 · 5분 내 송금]\n은행: ${acc?.bank_name}\n계좌: ${acc?.account_number}\n예금주: ${acc?.account_holder}`);
    fetchPublicData();
    fetchRequests();
  }

  const toggleTransport = (t: string) => {
    setTransports((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  };

  const percent = Math.min(100, Math.round((summary.total_matched_amount / (summary.goal_amount || 5000000)) * 100));

  return (
    <div className="min-h-screen bg-[#E9EEF5]">
      <style jsx global>{`
        @keyframes shimmerText {
          0% { background-position: -200% center; }
          100% { background-position: 200% center; }
        }
        .sku-shimmer {
          background: linear-gradient(90deg, #FFD117 0%, #FFFFFF 45%, #FFD117 55%, #FFD117 100%);
          background-size: 200% auto;
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
          animation: shimmerText 4s linear infinite;
        }
      `}</style>

      <div className="max-w-[440px] mx-auto min-h-screen bg-[#F5F7FB] shadow-2xl pb-24 relative overflow-x-hidden">
        {/* 상단 로얄 블루 헤더 (고정 로고 + 꽉 채움) */}
        <header className="sticky top-0 z-30 bg-[#1B56B8] text-white px-4 h-14 flex items-center justify-between shadow-md">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full overflow-hidden bg-white border border-white/40 flex-shrink-0">
              <img src="/sku-logo.png" alt="성결대학교 로고" className="w-full h-full object-cover" />
            </div>
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-extrabold text-[15px] tracking-tight truncate">성결대학교</span>
              <span className="text-white/50 text-xs">|</span>
              <span className="font-bold text-[12px] text-white/95 truncate">학생총회 지원</span>
              <span className="bg-[#FFD117] text-[#0E3373] text-[9px] font-extrabold px-1.5 py-0.5 rounded flex-shrink-0">
                재학생 운영
              </span>
            </div>
          </div>
          <button
            onClick={() => setModal('select')}
            className="flex-shrink-0 border border-white/70 bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold px-3 py-1 rounded-full transition"
          >
            {user ? '내 계정' : '로그인'}
          </button>
        </header>

        {/* 히어로 배너 (고정 워터마크 꽉 채움 + 빛나는 靈岩聖潔) */}
        <section className="relative bg-gradient-to-br from-[#0B2559] via-[#103575] to-[#1B56B8] text-white px-5 pt-7 pb-6 border-b-4 border-[#FFD117] overflow-hidden">
          <div className="absolute inset-0 pointer-events-none select-none overflow-hidden">
            <img
              src="/sku-logo.png"
              alt=""
              className="w-full h-full object-cover opacity-15"
            />
          </div>

          <div className="relative z-10">
          
            <h1 className="sku-shimmer text-[36px] font-serif font-extrabold tracking-widest mt-1 leading-tight">
              靈岩聖潔
            </h1>
            <p className="text-[14px] font-bold text-white/95 mt-1">
              성결대학교 학생총회 교통비 지원 플랫폼
            </p>

            {/* 대형 누적 지원금 숫자 */}
            <div className="mt-5 bg-white/10 backdrop-blur-sm border border-white/20 rounded-2xl p-4">
              <p className="text-[11px] text-white/80 font-medium">
                지금까지 <strong className="text-white">{summary.matched_count}건</strong>이 전달됐습니다.
              </p>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-[32px] font-extrabold tracking-tight text-white">
                  {summary.total_matched_amount.toLocaleString()}
                </span>
                <span className="text-[15px] font-bold text-white/90">원</span>
              </div>
              <div className="bg-white/20 rounded-full h-2 overflow-hidden mt-3">
                <div
                  className="bg-[#FFD117] h-full rounded-full transition-all duration-500"
                  style={{ width: `${percent}%` }}
                />
              </div>
              <div className="flex justify-between text-[10.5px] text-white/80 mt-1.5">
                <span>목표 5,000,000원</span>
                <span className="font-bold text-[#FFD117]">{percent}% 달성</span>
              </div>
            </div>
          </div>
        </section>

        {/* 함께하는 聖潔人 카드 */}
        <section className="px-4 -mt-3 relative z-20">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
            <div className="flex items-center justify-between">
              <p className="text-[12px] font-bold text-slate-600">
                함께하는 <span className="text-[#1B56B8] font-extrabold">聖潔人</span>
              </p>
              <span className="text-[10px] font-bold bg-[#EEF4FC] text-[#1B56B8] px-2 py-0.5 rounded-full">실시간</span>
            </div>
            <p className="text-[28px] font-extrabold text-[#103575] mt-1">
              {summary.matched_count}
              <span className="text-[14px] font-bold text-slate-600 ml-1">명</span>
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              재학생 <strong>0명</strong> · 선배 <strong>0명</strong> · 학생총회 참여 예정 <strong>0명</strong>
            </p>
          </div>
        </section>

        {/* 성결대 스타일 라운드 카드 액션 버튼 3개 */}
        <section className="px-4 pt-4 grid grid-cols-1 gap-2.5">
          <button
            onClick={() => setModal('write')}
            className="w-full bg-[#1B56B8] hover:bg-[#103575] text-white rounded-2xl px-4 py-3.5 flex items-center justify-between shadow-sm transition"
          >
            <div className="text-left">
              <p className="text-[14px] font-extrabold">교통비 지원 신청</p>
              <p className="text-[11px] text-white/80">재학생(@sungkyul.ac.kr) 인증 후 요청글 등록</p>
            </div>
            <span className="text-lg font-bold text-[#FFD117]">↗</span>
          </button>

          <button
            onClick={() => setActiveTab('requests')}
            className="w-full bg-white hover:bg-slate-50 text-[#103575] border-2 border-[#1B56B8]/30 rounded-2xl px-4 py-3.5 flex items-center justify-between shadow-sm transition"
          >
            <div className="text-left">
              <p className="text-[14px] font-extrabold">지원 요청 목록 보기</p>
              <p className="text-[11px] text-slate-500">후배들의 이동 경로와 예상 교통비 확인 · 1:1 매칭</p>
            </div>
            <span className="text-lg font-bold text-[#1B56B8]">↗</span>
          </button>

          <button
            onClick={() => setActiveTab('carpool')}
            className="w-full bg-white hover:bg-slate-50 text-[#991B1B] border-2 border-[#D92027]/25 rounded-2xl px-4 py-3.5 flex items-center justify-between shadow-sm transition"
          >
            <div className="text-left">
              <p className="text-[14px] font-extrabold">동승 지원 (카풀)</p>
              <p className="text-[11px] text-slate-500">학생총회 당일 안양·캠퍼스 방면 선배님 무료 동승 안내</p>
            </div>
            <span className="text-lg font-bold text-[#D92027]">↗</span>
          </button>
        </section>

        {/* 탭 바 */}
        <nav className="mt-5 px-3 border-b border-slate-200 bg-white flex items-center gap-4 overflow-x-auto">
          {([
            ['requests', '🤝 후원 요청'],
            ['carpool', '🚗 태워 주기'],
            ['prepay', '🎁 선결제'],
            ['terms', '📜 이용약관 · 내 정보'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={`py-3 text-[12.5px] whitespace-nowrap border-b-2 transition ${
                activeTab === key ? 'border-[#1B56B8] text-[#1B56B8] font-extrabold' : 'border-transparent text-slate-500 font-semibold'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        {/* 탭 본문 */}
        <main className="px-4 py-4 space-y-3.5">
          {activeTab === 'requests' && (
            <>
              <div className="flex items-center justify-between">
                <h3 className="text-[14.5px] font-extrabold text-[#103575]">후원 요청 목록 ({requests.length}건)</h3>
                <button onClick={() => setModal('write')} className="text-[11px] font-bold bg-[#D92027] text-white px-2.5 py-1.5 rounded-lg">
                  + 요청글 쓰기
                </button>
              </div>

              {requests.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-1.5">
                  <p className="text-[13.5px] font-extrabold text-slate-800">현재 등록된 지원 요청이 없습니다.</p>
                  <p className="text-[11.5px] text-slate-500">재학생 로그인 후 첫 번째 교통비 지원을 요청해 보세요.</p>
                </div>
              ) : (
                requests.map((r) => (
                  <div key={r.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2 shadow-sm">
                    <div className="flex justify-between items-start">
                      <div>
                        <p className="text-lg font-extrabold text-[#D92027]">{r.estimated_fare.toLocaleString()}원</p>
                        <p className="text-xs font-bold text-slate-800 mt-0.5">📍 {r.route_text}</p>
                      </div>
                      <div className="flex gap-1 flex-wrap justify-end">
                        {r.transport_types.map((t) => (
                          <span key={t} className="text-[10px] font-bold bg-[#EEF4FC] text-[#1B56B8] px-2 py-0.5 rounded">{t}</span>
                        ))}
                      </div>
                    </div>
                    <p className="text-xs text-slate-600">{r.message}</p>
                    <div className="flex justify-between items-center pt-2 border-t border-slate-100">
                      <span className="text-[10px] text-slate-400">계좌는 매칭 시 5분간 공개</span>
                      <button onClick={() => handleMatch(r)} className="px-3.5 py-1.5 rounded-lg bg-[#1B56B8] text-white text-xs font-bold">
                        1:1 매칭
                      </button>
                    </div>
                  </div>
                ))
              )}

              {/* 응원 / 감사 인사 피드 (비로그인 공개) */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
                <h4 className="text-[13px] font-extrabold text-[#103575]">응원 · 도착 인증 & 감사 인사 ({reviews.length}개)</h4>
                {reviews.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-3">아직 등록된 감사 인사가 없습니다.</p>
                ) : (
                  reviews.map((rev) => (
                    <div key={rev.id} className="border-t border-slate-100 pt-2">
                      <img src={rev.proof_img_url} alt="도착 인증" className="w-full h-36 object-cover rounded-xl mb-1.5" />
                      <p className="text-xs text-slate-700">{rev.thank_you_message}</p>
                    </div>
                  ))
                )}
              </div>
            </>
          )}

          {activeTab === 'carpool' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-xs text-slate-500">
              현재 등록된 태워 주기(무료 동승) 글이 없습니다.
            </div>
          )}

          {activeTab === 'prepay' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-xs text-slate-500">
              아직 등록된 선결제 공지가 없습니다.
            </div>
          )}

          {activeTab === 'terms' && (
            <div className="space-y-3">
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <p className="text-xs font-bold text-[#1B56B8]">{user ? '로그인됨' : '비로그인 상태'}</p>
                <p className="text-sm font-extrabold text-slate-800 mt-0.5">{user ? user.email : '로그인이 필요합니다'}</p>
              </div>
              <button onClick={() => setModal('terms')} className="w-full bg-white rounded-2xl border border-slate-200 p-4 text-left text-xs font-extrabold text-[#103575]">
                성결대학교 학생총회 지원 이용약관 전문 보기 (제1조 ~ 제21조)
              </button>
            </div>
          )}
        </main>

        {/* 하단 고정 4탭 바 */}
        <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[440px] h-16 bg-white/95 backdrop-blur border-t border-slate-200 grid grid-cols-4 z-40">
          {([
            ['requests', '🏠', '후원 목록'],
            ['carpool', '🚗', '태워 주기'],
            ['prepay', '🎁', '선결제'],
            ['terms', '📜', '약관·내 정보'],
          ] as const).map(([key, icon, label]) => (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={`flex flex-col items-center justify-center text-[11px] font-bold ${activeTab === key ? 'text-[#1B56B8]' : 'text-slate-500'}`}
            >
              <span className="text-lg">{icon}</span>
              <span>{label}</span>
            </button>
          ))}
        </nav>

        {/* 모달 영역 */}
        {modal && (
          <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-end sm:items-center justify-center">
            <div className="bg-white w-full max-w-[440px] max-h-[88vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-5 space-y-3">
              {modal === 'select' && (
                <>
                  <div className="flex justify-between items-center">
                    <h3 className="font-extrabold text-[#103575]">로그인 유형 선택</h3>
                    <button onClick={() => setModal(null)}>✕</button>
                  </div>
                  <button onClick={() => setModal('student')} className="w-full p-4 rounded-2xl border-2 border-[#1B56B8] bg-[#EEF4FC] text-left">
                    <p className="text-sm font-extrabold text-[#103575]">🎓 재학생 인증 & 로그인</p>
                    <p className="text-xs text-slate-600">성결대 계정(@sungkyul.ac.kr) + 모바일 ID OCR</p>
                  </button>
                  <button onClick={() => setModal('alumni')} className="w-full p-4 rounded-2xl border-2 border-[#D92027] bg-[#FEF2F2] text-left">
                    <p className="text-sm font-extrabold text-[#991B1B]">🤝 졸업생(선배) 로그인</p>
                    <p className="text-xs text-slate-600">일반 Google 계정(@gmail.com 등)</p>
                  </button>
                </>
              )}

              {modal === 'student' && (
                <>
                  <div className="flex justify-between items-center">
                    <h3 className="font-extrabold text-[#103575]">재학생 인증 & 로그인</h3>
                    <button onClick={() => setModal(null)}>✕</button>
                  </div>
                  <input value={stuEmail} onChange={(e) => setStuEmail(e.target.value)} placeholder="성결대 이메일 (@sungkyul.ac.kr)" className="w-full border rounded-xl px-3 py-2.5 text-sm" />
                  <div className="grid grid-cols-2 gap-2">
                    <input value={stuName} onChange={(e) => setStuName(e.target.value)} placeholder="성명" className="border rounded-xl px-3 py-2 text-sm" />
                    <input value={stuNumber} onChange={(e) => setStuNumber(e.target.value)} placeholder="학번 8자리" className="border rounded-xl px-3 py-2 text-sm" />
                  </div>
                  <input type="file" accept="image/*" onChange={(e) => setStuFile(e.target.files?.[0] || null)} className="w-full text-xs border border-dashed border-[#1B56B8] rounded-xl p-2.5" />
                  {ocrStatus && <p className="text-xs font-bold text-[#1B56B8]">{ocrStatus}</p>}
                  <button disabled={isLoading} onClick={handleStudentLogin} className="w-full py-3 rounded-xl bg-[#1B56B8] text-white text-sm font-extrabold">
                    {isLoading ? '판독 중...' : 'OCR 판독 후 인증 메일 받기'}
                  </button>
                </>
              )}

              {modal === 'alumni' && (
                <>
                  <div className="flex justify-between items-center">
                    <h3 className="font-extrabold text-[#991B1B]">졸업생(선배) 로그인</h3>
                    <button onClick={() => setModal(null)}>✕</button>
                  </div>
                  <input value={aluEmail} onChange={(e) => setAluEmail(e.target.value)} placeholder="일반 Google 계정 (예: senior@gmail.com)" className="w-full border rounded-xl px-3 py-2.5 text-sm" />
                  <button onClick={handleAlumniLogin} className="w-full py-3 rounded-xl bg-[#D92027] text-white text-sm font-extrabold">
                    일반 이메일로 로그인 메일 받기
                  </button>
                </>
              )}

              {modal === 'write' && (
                <>
                  <div className="flex justify-between items-center">
                    <h3 className="font-extrabold text-[#103575]">교통비 지원 요청 작성</h3>
                    <button onClick={() => setModal(null)}>✕</button>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {['버스', '지하철', '비행기', '택시'].map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => toggleTransport(t)}
                        className={`py-2 rounded-lg text-xs font-bold border ${transports.includes(t) ? 'bg-[#1B56B8] text-white border-[#1B56B8]' : 'bg-white text-slate-600'}`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
              <input
  value={routeText}
  onChange={(e) => setRouteText(e.target.value)}
  placeholder="이동 경로 (예: 서울역 ~ 성결대학교)"
  className="w-full border rounded-xl px-3 py-2.5 text-sm"
/>
                  <input
                    type="number"
                    value={fare}
                    onChange={(e) => setFare(e.target.value)}
                    placeholder="예상 교통비 (1,000 ~ 200,000원)"
                    className="w-full border rounded-xl px-3 py-2.5 text-sm"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <select
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      className="border rounded-xl px-2 py-2 text-xs"
                    >
                      <option value="카카오뱅크">카카오뱅크</option>
                      <option value="토스뱅크">토스뱅크</option>
                      <option value="케이뱅크">케이뱅크</option>
                      <option value="국민은행">KB국민은행</option>
                      <option value="신한은행">신한은행</option>
                      <option value="우리은행">우리은행</option>
                      <option value="하나은행">하나은행</option>
                      <option value="농협은행">NH농협은행</option>
                      <option value="기업은행">IBK기업은행</option>
                      <option value="SC제일은행">SC제일은행</option>
                      <option value="한국씨티은행">한국씨티은행</option>
                      <option value="iM뱅크(대구)">iM뱅크(대구)</option>
                      <option value="부산은행">BNK부산은행</option>
                      <option value="경남은행">BNK경남은행</option>
                      <option value="광주은행">광주은행</option>
                      <option value="전북은행">전북은행</option>
                      <option value="제주은행">제주은행</option>
                      <option value="수협은행">Sh수협은행</option>
                      <option value="새마을금고">새마을금고</option>
                      <option value="신협">신협</option>
                      <option value="우체국">우체국</option>
                      <option value="산업은행">KDB산업은행</option>
                    </select>
                    <input
                      value={accountNumber}
                      onChange={(e) => setAccountNumber(e.target.value)}
                      placeholder="본인 명의 계좌번호"
                      className="col-span-2 border rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                  <textarea value={writeMsg} onChange={(e) => setWriteMsg(e.target.value)} rows={2} placeholder="요청 메시지를 작성해 주세요." className="w-full border rounded-xl px-3 py-2 text-sm" />
                  <button onClick={handleCreateRequest} className="w-full py-3 rounded-xl bg-[#D92027] text-white text-sm font-extrabold">지원 요청 등록하기</button>
                </>
              )}

            {modal === 'terms' && (
                <>
                  <div className="flex justify-between items-center border-b pb-2 sticky top-0 bg-white">
                    <h3 className="font-extrabold text-[#103575]">이용약관 (제1조 ~ 제21조)</h3>
                    <button onClick={() => setModal(null)}>✕</button>
                  </div>
                  <div className="text-[11.5px] text-slate-700 leading-relaxed space-y-2.5 pr-1">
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
                  <button onClick={() => setModal(null)} className="w-full py-2.5 rounded-xl bg-[#1B56B8] text-white text-sm font-bold">확인</button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}