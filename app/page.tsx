'use client';

import React, { useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import Tesseract from 'tesseract.js';
import PhotoGuideView from './components/PhotoGuideView';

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
  | 'write'
  | 'proof'
  | 'carpool'
  | 'prepay'
  | 'login'
  | 'verify_student'
  | 'verify_alumni'
  | 'account'
  | 'guide'
  | 'photo_guide'
  | 'terms'
  | 'privacy';

/**
 * 이름 가운데 글자 마스킹 (예: 이진우 -> 이ㅇ우)
 */
function maskName(name?: string) {
  const n = (name || '익명').trim();
  if (n.length <= 1) return n;
  if (n.length === 2) return `${n[0]}ㅇ`;
  return `${n[0]}${'ㅇ'.repeat(n.length - 2)}${n[n.length - 1]}`;
}

/**
 * 표시 이름 생성: 닉네임 우선 표시 + (학과 XX학번)
 */
function formatDisplayName(prof?: {
  nickname?: string;
  department?: string;
  student_id?: string;
  name?: string;
  role?: string;
}) {
  const nick = (prof?.nickname || '').trim();
  const dept = (prof?.department || '').trim();
  const sid = (prof?.student_id || '').trim();

  if (nick) {
    if (dept && sid.length >= 4) {
      return `${nick} (${dept} ${sid.slice(2, 4)}학번${prof?.role === 'ALUMNI' ? ' 선배' : ''})`;
    }
    return `${nick}${prof?.role === 'ALUMNI' ? ' (선배)' : ''}`;
  }

  if (dept && sid.length >= 4) {
    return `${dept} ${sid.slice(2, 4)}학번${prof?.role === 'ALUMNI' ? ' 선배' : ''}`;
  }
  if (dept) {
    return `${dept}${prof?.role === 'ALUMNI' ? ' 선배' : ''}`;
  }
  return maskName(prof?.name);
}

export default function HomePage() {
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [requests, setRequests] = useState<any[]>([]);
  const [carpools, setCarpools] = useState<any[]>([]);
  const [view, setView] = useState<PageView>('home');

  // 메인 필터 / 응원 게시판 (초기 더미 2건 삭제 -> 0개 시작)
  const [reqFilter, setReqFilter] = useState<'ALL' | '교통' | '물품' | '기타'>('ALL');
  const [cheerInput, setCheerInput] = useState('');
  const [cheers, setCheers] = useState<{ author: string; time: string; text: string }[]>([]);

  // 관리자 코드 입력
  const [adminInput, setAdminInput] = useState('');

  // OCR 본인 확인 인증 상태
  const [stuNickname, setStuNickname] = useState('');
  const [stuName, setStuName] = useState('');
  const [stuDept, setStuDept] = useState('');
  const [stuNumber, setStuNumber] = useState('');
  const [stuFile, setStuFile] = useState<File | null>(null);
  const [ocrStatus, setOcrStatus] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // 교통비 지원 요청 작성 상태 (증빙 사진은 도착 후 후기 단계로 이동)
  const [transport, setTransport] = useState('버스');
  const [routeText, setRouteText] = useState('');
  const [fare, setFare] = useState('');
  const [bankName, setBankName] = useState('카카오뱅크');
  const [accountNumber, setAccountNumber] = useState('');
  const [writeMsg, setWriteMsg] = useState('');

  // 도착 후 후기·감사 인사 및 증빙 사진 3종 자동 반려 검증 상태
  const [proofTargetId, setProofTargetId] = useState<any>(null);
  const [proofMessage, setProofMessage] = useState('');
  const [venueFile, setVenueFile] = useState<File | null>(null);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [arrivalFile, setArrivalFile] = useState<File | null>(null);
  const [photoStatus, setPhotoStatus] = useState('');

  // 카풀 전용 상태
  const [carpoolTab, setCarpoolTab] = useState<'ALL' | 'NEED_RIDE' | 'OFFER_RIDE'>('ALL');
  const [cpFormType, setCpFormType] = useState<null | 'NEED_RIDE' | 'OFFER_RIDE'>(null);
  const [cpDepart, setCpDepart] = useState('');
  const [cpDest, setCpDest] = useState('성결대학교');
  const [cpTime, setCpTime] = useState('');
  const [cpMsg, setCpMsg] = useState('');

  // 권한 판별 변수
  const isStudent = profile?.role === 'STUDENT';
  const isAlumni = profile?.role === 'ALUMNI';
  const isAdmin = profile?.role === 'ADMIN' || user?.isAdmin;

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
    setProfile({
      nickname: '총회운영진',
      name: '관리자',
      department: '학생총회 운영진',
      student_id: '',
      role: 'ADMIN',
      is_verified: true,
    });
    setAdminInput('');
    setView('home');
    alert('관리자 모드로 전환되었습니다.');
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

  // OCR 본인 확인 (이름 + 학번 AND 조건 엄격 검증)
  async function handleVerifyDocument(type: 'student' | 'alumni') {
    if (!stuNickname.trim()) {
      alert('사이트에서 활동할 닉네임을 입력해 주세요.');
      return;
    }
    if (!stuDept.trim()) {
      alert('학과명(예: 컴퓨터공학과)을 입력해 주세요.');
      return;
    }
    if (!stuName.trim()) {
      alert('본인 확인을 위해 실명(성명)을 정확히 입력해 주세요.');
      return;
    }
    if (!stuFile) {
      alert(type === 'student' ? '모바일 ID 사진을 첨부해 주세요.' : '졸업증명서 사진을 첨부해 주세요.');
      return;
    }
    if (type === 'student' && stuNumber.trim().length < 8) {
      alert('학번 8자리(예: 20250499)를 정확히 입력해 주세요.');
      return;
    }

    setIsLoading(true);
    setOcrStatus(type === 'student' ? '모바일 ID 텍스트 추출 및 대조 중...' : '졸업증명서 텍스트 추출 및 대조 중...');
    try {
      const result = await Tesseract.recognize(stuFile, 'kor+eng');
      const text = (result.data.text || '').replace(/\s+/g, '');
      const cleanName = stuName.trim().replace(/\s+/g, '');
      const cleanNumber = stuNumber.trim().replace(/\s+/g, '');

      const hasSchool =
        text.includes('성결') ||
        text.toUpperCase().includes('SUNGKYUL') ||
        text.toUpperCase().includes('SKU');

      if (type === 'student') {
        const hasName = text.includes(cleanName);
        const hasNumber = text.includes(cleanNumber);
        if (!hasSchool || !hasName || !hasNumber) {
          setOcrStatus(
            `✗ 반려: 사진 속 텍스트와 입력 정보(학교명:${hasSchool ? 'O' : 'X'}, 이름:${hasName ? 'O' : 'X'}, 학번:${hasNumber ? 'O' : 'X'})가 일치하지 않습니다.`
          );
          setIsLoading(false);
          return;
        }
      } else {
        const hasGrad = text.includes('졸업') || text.includes('학사') || text.includes('증명');
        const hasName = text.includes(cleanName);
        const hasNumber = cleanNumber ? text.includes(cleanNumber) : true;
        if (!hasSchool || !hasGrad || !hasName || !hasNumber) {
          setOcrStatus(
            `✗ 반려: 증명서 속 텍스트와 입력 정보(학교명:${hasSchool ? 'O' : 'X'}, 졸업문구:${hasGrad ? 'O' : 'X'}, 이름:${hasName ? 'O' : 'X'}${cleanNumber ? `, 학번:${hasNumber ? 'O' : 'X'}` : ''})가 일치하지 않습니다.`
          );
          setIsLoading(false);
          return;
        }
      }

      if (user && !user.isAdmin) {
        const payload = {
          id: user.id,
          email: user.email,
          name: stuName.trim(),
          nickname: stuNickname.trim(),
          department: stuDept.trim(),
          student_id: stuNumber.trim(),
          role: type === 'student' ? 'STUDENT' : 'ALUMNI',
          is_verified: true,
        };
        const { error } = await supabase.from('profiles').upsert(payload);
        if (error) throw error;
        setProfile(payload);
      }

      setOcrStatus('✓ 본인 확인 및 인증이 완료되었습니다!');
      setStuFile(null);
      setView('guide');
    } catch (err: any) {
      alert('인증 오류: ' + (err.message || '잠시 후 다시 시도해 주세요.'));
    } finally {
      setIsLoading(false);
    }
  }

  // 1) 교통비 지원 요청 등록 (간편 등록 — 증빙 사진은 도착 후 후기 단계에서 첨부)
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
      const displayAuthor = formatDisplayName(profile || { name: user.email });
      const { error } = await supabase.from('requests').insert({
        user_id: user.id,
        author_name: displayAuthor,
        transport,
        route: routeText.trim(),
        fare: fareNum,
        bank_name: bankName,
        account_number: accountNumber.trim(),
        message: writeMsg.trim(),
        status: 'OPEN',
      });
      if (error) throw error;

      alert('교통비 지원 요청이 등록되었습니다! 도착 후 [도착 인증·후기 작성]을 완료해 주세요.');
      setRouteText('');
      setFare('');
      setAccountNumber('');
      setWriteMsg('');
      fetchRequests();
      setView('home');
    } catch (err: any) {
      alert('등록 오류: ' + (err.message || '잠시 후 다시 시도해 주세요.'));
    } finally {
      setIsLoading(false);
    }
  }

  // 2) 도착 후 후기·감사 인사 등록 + 증빙 사진 3종 OCR 자동 반려 검증
  async function handleSubmitProof() {
    if (!user) {
      alert('로그인 후 이용해 주세요.');
      setView('login');
      return;
    }
    if (!proofMessage.trim()) {
      alert('도착 후기와 선배님께 전할 감사 인사를 입력해 주세요.');
      return;
    }
    if (!venueFile || !receiptFile || !arrivalFile) {
      alert('안내사항에 따라 현장 사진, 결제 영수증, 도착 사진 3장을 모두 첨부해 주세요.');
      return;
    }
    if (venueFile.size < 15000 || receiptFile.size < 15000 || arrivalFile.size < 15000) {
      setPhotoStatus('✗ 반려: 너무 흐리거나 해상도가 낮은 사진이 포함되어 있습니다.');
      alert('반려: 어둡거나 식별이 어려운 낮은 해상도의 사진은 등록할 수 없습니다.');
      return;
    }

    setIsLoading(true);
    setPhotoStatus('영수증 및 증빙 사진 자동 판독 중...');
    try {
      // 결제 영수증 OCR 검증
      const receiptOcr = await Tesseract.recognize(receiptFile, 'kor+eng');
      const rText = (receiptOcr.data.text || '').replace(/\s+/g, '');

      if (rText.includes('예상요금') || rText.includes('호출하기') || rText.includes('예상약')) {
        setPhotoStatus('✗ 반려: 예상 요금·호출 화면은 영수증으로 인정되지 않습니다.');
        alert('반려되었습니다: 예상 요금 화면 대신 실제 [결제 완료] 영수증을 올려 주세요.');
        setIsLoading(false);
        return;
      }

      const hasAmount = rText.includes('원') || rText.includes('합계') || rText.includes('금액');
      const hasApprovalOrTime =
        rText.includes('승인') || rText.includes('결제') || rText.includes('시각') || rText.includes('거래');

      if (!hasAmount || !hasApprovalOrTime) {
        setPhotoStatus('✗ 반려: 영수증에서 금액·결제 시각·승인번호를 확인할 수 없습니다.');
        alert('반려되었습니다: 금액, 결제 시각, 승인번호(또는 차량번호)가 선명하게 보이는 결제 영수증을 올려 주세요.');
        setIsLoading(false);
        return;
      }

      // 현장 사진 OCR 검증
      const venueOcr = await Tesseract.recognize(venueFile, 'kor+eng');
      const vText = (venueOcr.data.text || '').replace(/\s+/g, '');
      const hasVenueKeyword =
        vText.includes('총회') || vText.includes('성결') || vText.includes('학생') || vText.includes('2027');

      if (!hasVenueKeyword) {
        setPhotoStatus('✗ 반려: 현장 사진에서 학생총회 현수막·안내판이 확인되지 않았습니다.');
        alert('반려되었습니다: 현수막이나 무대, 안내판처럼 성결대학교 학생총회 장소가 보이게 촬영한 사진을 올려 주세요.');
        setIsLoading(false);
        return;
      }

      const displayAuthor = formatDisplayName(profile || { name: user.email });

      // 응원 & 감사 인사 게시판에 자동 등록
      setCheers((prev) => [
        { author: displayAuthor, time: '방금 전', text: proofMessage.trim() },
        ...prev,
      ]);

      if (proofTargetId) {
        await supabase.from('requests').update({ status: 'DONE' }).eq('id', proofTargetId);
        fetchRequests();
      }

      setPhotoStatus('✓ 증빙 사진 확인 및 후기·감사 인사 등록 완료!');
      alert('증빙 사진 판독을 통과하여 후기 및 감사 인사가 등록되었습니다!');
      setProofMessage('');
      setProofTargetId(null);
      setVenueFile(null);
      setReceiptFile(null);
      setArrivalFile(null);
      setView('home');
    } catch (err: any) {
      setPhotoStatus('✗ 판독 또는 등록 중 오류가 발생했습니다.');
      alert('등록 오류: ' + (err.message || '잠시 후 다시 시도해 주세요.'));
    } finally {
      setIsLoading(false);
    }
  }

  // 3) 응원 & 감사 인사 등록 (로그인 필수)
  function handleAddCheer() {
    if (!user) {
      alert('응원 및 감사 인사는 로그인 후 작성할 수 있습니다.');
      setView('login');
      return;
    }
    if (!cheerInput.trim()) {
      alert('응원 메시지를 입력해 주세요.');
      return;
    }
    const author = formatDisplayName(profile || { name: user.email });
    setCheers((prev) => [{ author, time: '방금 전', text: cheerInput.trim() }, ...prev]);
    setCheerInput('');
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

    const displayAuthor = formatDisplayName(profile || { name: user.email });

    setIsLoading(true);
    try {
      const { error } = await supabase.from('carpools').insert({
        user_id: user.id,
        author_name: displayAuthor,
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
    if (isStudent && item.carpool_type === 'NEED_RIDE') {
      alert('재학생끼리는 카풀 매칭을 할 수 없습니다. 졸업생(선배)의 태워 주기 글만 매칭 가능합니다.');
      return;
    }
    if (isAlumni && item.carpool_type === 'OFFER_RIDE') {
      alert('졸업생끼리는 카풀 매칭을 할 수 없습니다. 재학생(후배)의 동승 희망 글만 매칭 가능합니다.');
      return;
    }

    const displayMatcher = formatDisplayName(profile || { name: user.email });

    try {
      const { error } = await supabase
        .from('carpools')
        .update({ status: 'MATCHED', matched_by: displayMatcher })
        .eq('id', item.id);
      if (error) throw error;

      alert('카풀 매칭이 완료되었습니다! (무료 동승 원칙 준수)');
      fetchCarpools();
    } catch (err: any) {
      alert('매칭 오류: ' + (err.message || '잠시 후 다시 시도해 주세요.'));
    }
  }

  const filteredRequests = requests.filter((r) => {
    if (reqFilter === 'ALL' || reqFilter === '교통') return true;
    return false;
  });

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
    <div className="min-h-screen bg-[#eef2f8] text-slate-900 flex justify-center">
      <div className="w-full max-w-[460px] bg-[#f4f7fc] min-h-screen shadow-xl relative pb-24">
        {/* 상단 블루 헤더 */}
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
            <section className="relative bg-gradient-to-b from-[#17428F] to-[#1D54B5] text-white px-5 pt-7 pb-9 overflow-hidden">
              <img
                src="/sku-logo.png"
                alt=""
                className="pointer-events-none select-none absolute -right-10 -top-6 w-64 h-64 opacity-10 object-contain"
              />
              <div className="relative z-10">
                <h1 className="text-[42px] font-gungsuh yeongam-shimmer leading-tight">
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

            <main className="px-4 -mt-4 relative z-20 space-y-3.5 pb-6">
              {/* 영암성결 학생총회 안내 카드 */}
              <section className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="bg-amber-100 text-amber-800 text-[10px] font-extrabold px-2 py-0.5 rounded">
                      안내
                    </span>
                    <h2 className="text-[14px] font-extrabold text-[#103575]">영암성결 학생총회 안내</h2>
                  </div>
                  <button
                    onClick={() => setView('photo_guide')}
                    className="text-[11px] font-bold text-[#1B56B8] underline underline-offset-2"
                  >
                    사진·영수증 안내
                  </button>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  학교를 향한 진심으로 모여주신 학우 여러분과 선배님들께 진심으로 감사드립니다.
                  본 플랫폼은 자금을 보관·중개하지 않고 선배와 후배를 1:1로 연결합니다.
                </p>
                <div className="bg-slate-50 rounded-xl p-3 space-y-1.5 text-[11.5px] text-slate-700">
                  <p>
                    <strong className="text-[#1B56B8] inline-block w-14">교통비 요청</strong>
                    이동 경로·예상 금액·본인 명의 계좌 등록
                  </p>
                  <p>
                    <strong className="text-[#1B56B8] inline-block w-14">도착 인증</strong>
                    도착 후 증빙 사진 3장·감사글 작성
                  </p>
                  <p>
                    <strong className="text-[#1B56B8] inline-block w-14">입금 확인</strong>
                    후배님은 입금 확인을 누르고 감사인사를 남겨주세요
                  </p>
                </div>
              </section>

              {/* 함께하는 聖潔人 통계 카드 */}
              <section className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-slate-500">
                    함께하는 <span className="font-gungsuh text-[#103575] text-[14px] tracking-[0.08em]">聖潔人</span>
                  </p>
                  <p className="text-[28px] font-black text-[#103575] leading-tight mt-0.5">
                    {requests.length + carpools.length}
                    <span className="text-sm font-bold text-slate-700 ml-0.5">명</span>
                  </p>
                </div>
                <div className="text-right text-[11.5px] text-slate-600 space-y-1">
                  <p>
                    재학생 <strong className="text-[#1B56B8]">{requests.length}명</strong> · 선배{' '}
                    <strong className="text-[#D92027]">{doneCount}명</strong>
                  </p>
                  <p>
                    카풀 참여 예정 <strong className="text-slate-900">{carpools.length}명</strong>
                  </p>
                </div>
              </section>

              {/* 응원 & 감사 인사 카드 (로그인 필수, 0개 시작) */}
              <section className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-[14px] font-extrabold text-slate-900">
                    응원 & 감사 인사 <span className="text-[#1B56B8]">{cheers.length}개</span>
                  </h2>
                  <span className="text-[10px] font-bold bg-blue-50 text-[#1B56B8] px-2 py-0.5 rounded-full">
                    전체 공개
                  </span>
                </div>
                <div className="flex gap-2">
                  <input
                    value={cheerInput}
                    onChange={(e) => setCheerInput(e.target.value)}
                    onFocus={() => {
                      if (!user) {
                        alert('응원 및 감사 인사는 로그인 후 작성할 수 있습니다.');
                        setView('login');
                      }
                    }}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleAddCheer(); }}
                    placeholder={
                      user
                        ? '선후배님께 따뜻한 한마디를 남겨주세요'
                        : '로그인 후 응원 메시지를 남길 수 있습니다'
                    }
                    className="flex-1 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 bg-white placeholder:text-slate-400"
                  />
                  <button
                    onClick={handleAddCheer}
                    className="px-4 py-2 rounded-xl bg-[#1B56B8] text-white text-xs font-bold shrink-0"
                  >
                    등록
                  </button>
                </div>
                {cheers.length === 0 ? (
                  <p className="text-center text-[11.5px] text-slate-400 py-3">
                    아직 등록된 응원 및 감사 인사가 없습니다.
                  </p>
                ) : (
                  <div className="space-y-2.5 pt-1">
                    {cheers.map((c, idx) => (
                      <div key={idx} className="text-xs leading-relaxed border-b border-slate-100 last:border-b-0 pb-2 last:pb-0">
                        <p className="font-bold text-[#1B56B8]">
                          {c.author} <span className="text-slate-400 font-normal">· {c.time}</span>
                        </p>
                        <p className="text-slate-700 mt-0.5">{c.text}</p>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* 후원 전 인증 자료 반드시 확인 주의 박스 */}
              <section className="bg-red-50/70 rounded-2xl p-4 border border-red-200 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="bg-[#D92027] text-white text-[10px] font-extrabold px-1.5 py-0.5 rounded">
                      중요
                    </span>
                    <h3 className="text-xs font-extrabold text-[#991B1B]">후원 전 인증 자료 반드시 확인</h3>
                  </div>
                  <button
                    onClick={() => setView('photo_guide')}
                    className="text-[11px] font-bold text-[#D92027] underline underline-offset-2"
                  >
                    예시 보기
                  </button>
                </div>
                <ul className="text-[11.5px] text-red-900/90 space-y-1 list-disc list-inside">
                  <li><strong>현장 인증:</strong> 도착 후 총회 장소가 보이는 사진과 도착 사진을 확인하세요.</li>
                  <li><strong>영수증 확인:</strong> 영수증 금액이 요청 금액보다 적거나 같은지 확인하세요.</li>
                  <li><strong>후원 연결:</strong> &apos;매칭하기&apos; 후 5분 내 송금, 초과 시 자동 해제됩니다.</li>
                </ul>
              </section>

              {/* 자동 매칭 카드 */}
              <section className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-3">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">자동 매칭</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    금액만 정하시면 기다리는 후배와 1:1로 즉시 연결해 드려요.
                  </p>
                </div>
                {isStudent ? (
                  <div className="w-full py-3 rounded-xl bg-slate-100 text-slate-500 text-xs font-bold text-center">
                    후원 매칭은 졸업생(선배) 계정에서만 가능합니다.
                  </div>
                ) : (
                  <button
                    onClick={() => {
                      if (!user) { setView('login'); return; }
                      alert('아래 후원 요청 목록에서 1:1 매칭하기 버튼을 눌러주세요.');
                    }}
                    className="w-full py-3 rounded-xl bg-[#1B56B8] hover:bg-[#103575] text-white text-sm font-extrabold transition"
                  >
                    자동 매칭 열기
                  </button>
                )}
              </section>

              {/* 후원 요청 리스트 영역 */}
              <section className="space-y-3 pt-1">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-extrabold text-slate-900">
                    후원 요청 <span className="text-[#D92027]">{filteredRequests.length}건</span>
                  </h3>
                  {!isAlumni && (
                    <button
                      onClick={() => setView(user ? 'write' : 'login')}
                      className="text-xs font-bold text-[#1B56B8] bg-white border border-blue-200 px-3 py-1.5 rounded-lg"
                    >
                      + 요청글 쓰기
                    </button>
                  )}
                </div>

                <div className="flex gap-1.5">
                  {(['ALL', '교통', '물품', '기타'] as const).map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setReqFilter(tab)}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                        reqFilter === tab
                          ? 'bg-[#1B56B8] text-white border-[#1B56B8]'
                          : 'bg-white text-slate-600 border-slate-200'
                      }`}
                    >
                      {tab === 'ALL' ? `전체 ${requests.length}` : tab === '교통' ? `교통 ${requests.length}` : `${tab} 0`}
                    </button>
                  ))}
                </div>

                {filteredRequests.length === 0 ? (
                  <div className="bg-white rounded-2xl p-8 text-center text-xs text-slate-500 border border-slate-200">
                    등록된 후원 요청이 없습니다.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredRequests.map((r) => (
                      <div key={r.id} className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-2">
                        <div className="flex items-start justify-between">
                          <div>
                            <p className="text-xs font-extrabold text-slate-900">
                              {r.author_name || '성결대 재학생'}
                            </p>
                            <p className="text-[20px] font-black text-[#D92027] leading-tight mt-0.5">
                              {Number(r.fare).toLocaleString()}원
                            </p>
                          </div>
                          <span className="text-[10.5px] font-bold bg-blue-50 text-[#1B56B8] px-2.5 py-1 rounded-full">
                            {r.transport}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-slate-700">{r.route}</p>
                        {r.message && <p className="text-xs text-slate-600 leading-relaxed">{r.message}</p>}
                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                          <span className="text-[11px] text-slate-400">
                            {r.status === 'DONE' ? '도착 인증 완료' : '계좌는 매칭 시 5분간 공개'}
                          </span>
                          {r.status === 'DONE' ? (
                            <span className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-bold">
                              인증 완료
                            </span>
                          ) : user && r.user_id === user.id ? (
                            <button
                              onClick={() => {
                                setProofTargetId(r.id);
                                setPhotoStatus('');
                                setView('proof');
                              }}
                              className="px-3.5 py-2 rounded-xl bg-[#D92027] text-white text-xs font-bold"
                            >
                              도착 인증·후기 작성
                            </button>
                          ) : isStudent ? (
                            <span className="px-3.5 py-2 rounded-xl bg-slate-100 text-slate-400 text-xs font-bold">
                              선배 전용 매칭
                            </span>
                          ) : (
                            <button
                              onClick={() => {
                                if (!user) { setView('login'); return; }
                                alert(`${r.author_name} 학우님과 1:1 매칭 요청이 접수되었습니다.`);
                              }}
                              className="px-4 py-2 rounded-xl bg-[#1B56B8] text-white text-xs font-bold"
                            >
                              1:1 매칭하기
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* 하단 이용약관 & 개인정보 처리방침 & 재학생 자발 운영 안내 */}
              <div className="pt-5 pb-3 text-center space-y-2 border-t border-slate-200/80">
                <div className="flex items-center justify-center gap-3 text-[11px] text-slate-500">
                  <button
                    onClick={() => setView('terms')}
                    className="hover:text-slate-800 underline underline-offset-2"
                  >
                    이용약관
                  </button>
                  <span className="text-slate-300">|</span>
                  <button
                    onClick={() => setView('privacy')}
                    className="font-bold text-slate-600 hover:text-[#1B56B8] underline underline-offset-2"
                  >
                    개인정보 처리방침
                  </button>
                </div>
                <p className="text-[11px] font-bold text-slate-600">
                  본 플랫폼은 성결대학교 재학생이 자발적으로 운영합니다.
                </p>
                <p className="text-[10px] text-slate-400">
                  성결대학교 공식 사이트가 아닙니다.
                </p>
              </div>
            </main>
          </>
        )}

        {/* ===== 2. 교통비 지원 요청 작성 전용 페이지 (간편 등록) ===== */}
        {view === 'write' && (
          <main className="p-5 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="text-lg font-extrabold text-[#103575]">교통비 지원 요청 작성</h2>
              <button onClick={() => setView('home')} className="text-xs font-bold text-slate-500">← 돌아가기</button>
            </div>
            <div className="flex items-center justify-between text-xs">
              <p className="text-slate-500">
                작성자 표시: <strong className="text-[#1B56B8]">{formatDisplayName(profile || { name: user?.email })}</strong>
              </p>
              <button
                onClick={() => setView('photo_guide')}
                className="font-bold text-[#1B56B8] underline underline-offset-2"
              >
                증빙 안내 보기
              </button>
            </div>
            <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3 text-[11.5px] text-[#103575]">
              ※ 증빙 사진 3장(현장·영수증·도착)은 <strong>도착 후 [도착 인증·후기 작성]</strong> 단계에서 첨부합니다.
            </div>
            <div className="grid grid-cols-4 gap-2">
              {['버스', '지하철', '비행기', '택시'].map((t) => (
                <button
                  key={t}
                  onClick={() => setTransport(t)}
                  className={`py-2.5 rounded-xl text-xs font-bold border transition ${
                    transport === t ? 'bg-[#103575] text-white border-[#103575]' : 'bg-white text-slate-800 border-slate-300'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <input
              value={routeText}
              onChange={(e) => setRouteText(e.target.value)}
              placeholder="이동 경로 (예: 한성대입구역 ~ 성결대학교)"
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
                  <option key={b} value={b} className="text-slate-900 bg-white">{b}</option>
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

        {/* ===== 2-1. 도착 후 후기·감사 인사 및 증빙 사진 3장 제출 페이지 ===== */}
        {view === 'proof' && (
          <main className="p-5 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="text-lg font-extrabold text-[#103575]">도착 인증 · 감사 인사 작성</h2>
              <button onClick={() => setView('home')} className="text-xs font-bold text-slate-500">← 돌아가기</button>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>도착 후 증빙 사진 3장과 감사 인사를 남겨주세요.</span>
              <button
                onClick={() => setView('photo_guide')}
                className="font-bold text-[#1B56B8] underline underline-offset-2 shrink-0"
              >
                안내 보기
              </button>
            </div>

            <textarea
              value={proofMessage}
              onChange={(e) => setProofMessage(e.target.value)}
              rows={4}
              placeholder="무사히 도착한 소감과 지원해 주신 선배님께 전할 감사 인사를 작성해 주세요."
              className="w-full border border-slate-300 rounded-xl px-3.5 py-3 text-sm text-slate-900 bg-white placeholder:text-slate-400"
            />

            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2.5 text-xs">
              <p className="font-extrabold text-[#103575]">증빙 사진 첨부 (필수 3장)</p>
              <label className="block space-y-1">
                <span className="font-bold text-slate-700">01. 총회 현장 인증샷 (현수막·무대 포함)</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setVenueFile(e.target.files?.[0] || null)}
                  className="w-full text-[11px] bg-white border border-slate-300 rounded-xl p-2"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-bold text-slate-700">02. 결제 완료 영수증 (금액·시각·승인번호 필수)</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
                  className="w-full text-[11px] bg-white border border-slate-300 rounded-xl p-2"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-bold text-slate-700">03. 하차·도착 지점 인증 (역명·정류장·표지판)</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setArrivalFile(e.target.files?.[0] || null)}
                  className="w-full text-[11px] bg-white border border-slate-300 rounded-xl p-2"
                />
              </label>
              {photoStatus && (
                <p className={`font-bold text-[11.5px] ${photoStatus.startsWith('✓') ? 'text-emerald-700' : 'text-[#D92027]'}`}>
                  {photoStatus}
                </p>
              )}
            </div>

            <button
              disabled={isLoading}
              onClick={handleSubmitProof}
              className="w-full py-3.5 rounded-xl bg-[#D92027] hover:bg-[#b91c1c] text-white text-sm font-extrabold"
            >
              {isLoading ? '증빙 사진 판독 및 등록 중...' : '증빙 제출 및 감사 인사 등록'}
            </button>
          </main>
        )}

        {/* ===== 3. 무료 카풀(태워 주기) 전용 페이지 ===== */}
        {view === 'carpool' && (
          <main className="p-5 space-y-4">
            <div className="border-b pb-3">
              <h2 className="text-lg font-extrabold text-[#103575]">무료 카풀 (태워 주기)</h2>
              <p className="text-xs text-slate-500 mt-1">
                재학생은 동승 희망 구간을, 졸업생은 태워 줄 구간을 등록하고 서로 매칭할 수 있습니다.
              </p>
            </div>

            <div className={`grid gap-2 ${isAdmin || !user ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {(!user || isStudent || isAdmin) && (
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
              )}
              {(!user || isAlumni || isAdmin) && (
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
              )}
            </div>

            {cpFormType && (
              <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5 shadow-sm">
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

            <div className="grid grid-cols-3 gap-1.5 bg-slate-200/70 p-1 rounded-xl">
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
              <div className="py-12 text-center text-xs text-slate-500 bg-white rounded-2xl border border-slate-200">
                등록된 카풀 글이 없습니다.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredCarpools.map((c) => (
                  <div key={c.id} className="border border-slate-200 rounded-2xl p-4 bg-white shadow-sm space-y-1.5">
                    <div className="flex justify-between items-center">
                      <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                        c.carpool_type === 'OFFER_RIDE' ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-[#1B56B8]'
                      }`}>
                        {c.carpool_type === 'OFFER_RIDE' ? '태워 주기(졸업생)' : '동승 희망(재학생)'}
                      </span>
                      <span className="text-[11px] font-bold text-slate-500">{c.depart_time}</span>
                    </div>
                    <p className="text-sm font-bold text-slate-900">{c.departure} → {c.destination}</p>
                    {c.message && <p className="text-xs text-slate-600">{c.message}</p>}
                    <div className="pt-1 flex justify-between items-center">
                      <span className="text-[11px] text-slate-500">{c.author_name}</span>
                      {c.status === 'MATCHED' ? (
                        <span className="text-[11px] font-bold text-emerald-700">매칭 완료 ({c.matched_by})</span>
                      ) : (isStudent && c.carpool_type === 'NEED_RIDE') || (isAlumni && c.carpool_type === 'OFFER_RIDE') ? (
                        <span className="text-[11px] font-bold text-slate-400">
                          {isStudent ? '졸업생 매칭 대기' : '재학생 매칭 대기'}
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

        {/* ===== 4. 선결제 전용 페이지 ===== */}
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

        {/* ===== 5. 로그인 전용 페이지 (재학생 / 졸업생 분리) ===== */}
        {view === 'login' && (
          <main className="p-5 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="text-lg font-extrabold text-[#103575]">로그인</h2>
              <button onClick={() => setView('home')} className="text-xs font-bold text-slate-500">
                ← 홈으로
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              본인 유형에 맞는 로그인 버튼을 선택해 주세요.
            </p>

            {/* 재학생 로그인 */}
            <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-4 space-y-2.5">
              <div>
                <p className="text-sm font-extrabold text-[#103575]">재학생 로그인</p>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  반드시 학교 Google 계정(<strong>@sungkyul.ac.kr</strong>)으로 로그인해 주세요.
                </p>
              </div>
              <button
                onClick={async () => {
                  const { error } = await supabase.auth.signInWithOAuth({
                    provider: 'google',
                    options: {
                      redirectTo: window.location.origin,
                      queryParams: { hd: 'sungkyul.ac.kr', prompt: 'select_account' },
                    },
                  });
                  if (error) alert('구글 로그인 오류: ' + error.message);
                }}
                className="w-full py-3.5 rounded-xl bg-[#1B56B8] hover:bg-[#103575] text-white text-sm font-extrabold shadow-sm transition"
              >
                재학생 Google 로그인 (@sungkyul.ac.kr)
              </button>
            </div>

            {/* 졸업생 로그인 */}
            <div className="bg-red-50/70 border border-red-200 rounded-2xl p-4 space-y-2.5">
              <div>
                <p className="text-sm font-extrabold text-[#991B1B]">졸업생(선배) 로그인</p>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  일반 개인 Google 계정으로 로그인 후 졸업증명서로 동문 인증을 진행합니다.
                </p>
              </div>
              <button
                onClick={async () => {
                  const { error } = await supabase.auth.signInWithOAuth({
                    provider: 'google',
                    options: {
                      redirectTo: window.location.origin,
                      queryParams: { prompt: 'select_account' },
                    },
                  });
                  if (error) alert('구글 로그인 오류: ' + error.message);
                }}
                className="w-full py-3.5 rounded-xl bg-[#D92027] hover:bg-[#b91c1c] text-white text-sm font-extrabold shadow-sm transition"
              >
                졸업생 일반 Google 로그인
              </button>
            </div>

            <div className="pt-4 border-t border-slate-200">
              <input
                value={adminInput}
                onChange={(e) => setAdminInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && adminInput.trim() === ADMIN_CODE) enterAdminMode();
                }}
                placeholder="관리자 코드 (일반 이용자 입력 불필요)"
                className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-xs text-slate-900 bg-white placeholder:text-slate-400"
              />
            </div>
          </main>
        )}

        {/* ===== 6. 재학생/졸업생 OCR 인증 (닉네임 + 이름/학번 AND 일치 검증) ===== */}
        {view === 'verify_student' && (
          <main className="p-5 space-y-4">
            <h2 className="text-lg font-extrabold text-[#103575] border-b pb-3">재학생 인증 (모바일 ID)</h2>
            <p className="text-xs text-slate-600">로그인 계정: <strong>{user?.email}</strong></p>
            <input
              value={stuNickname}
              onChange={(e) => setStuNickname(e.target.value)}
              placeholder="활동 닉네임 (예: 안양의수호자)"
              className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm text-slate-900 bg-white placeholder:text-slate-400"
            />
            <input
              value={stuDept}
              onChange={(e) => setStuDept(e.target.value)}
              placeholder="학과명 (예: 컴퓨터공학과)"
              className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm text-slate-900 bg-white placeholder:text-slate-400"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                value={stuName}
                onChange={(e) => setStuName(e.target.value)}
                placeholder="성명 (실명 비공개)"
                className="border border-slate-300 rounded-xl px-3 py-2.5 text-sm text-slate-900 bg-white placeholder:text-slate-400"
              />
              <input
                value={stuNumber}
                onChange={(e) => setStuNumber(e.target.value)}
                placeholder="학번 8자리 (예: 20250499)"
                className="border border-slate-300 rounded-xl px-3 py-2.5 text-sm text-slate-900 bg-white placeholder:text-slate-400"
              />
            </div>
            <p className="text-[11px] text-[#1B56B8]">
              ※ 화면에는 실명 대신 <strong>{stuNickname || '닉네임'} ({stuDept || '컴퓨터공학과'} {stuNumber.length >= 4 ? `${stuNumber.slice(2, 4)}학번` : 'XX학번'})</strong> 형태로 표시됩니다.
            </p>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setStuFile(e.target.files?.[0] || null)}
              className="w-full text-xs text-slate-900 bg-white border border-dashed border-[#1B56B8] rounded-xl p-3"
            />
            {ocrStatus && (
              <p className={`text-xs font-bold ${ocrStatus.startsWith('✓') ? 'text-emerald-700' : 'text-[#D92027]'}`}>
                {ocrStatus}
              </p>
            )}
            <button
              disabled={isLoading}
              onClick={() => handleVerifyDocument('student')}
              className="w-full py-3.5 rounded-xl bg-[#1B56B8] text-white text-sm font-extrabold"
            >
              {isLoading ? '판독 및 대조 중...' : '모바일 ID 판독 및 인증 완료'}
            </button>
          </main>
        )}

        {view === 'verify_alumni' && (
          <main className="p-5 space-y-4">
            <h2 className="text-lg font-extrabold text-[#991B1B] border-b pb-3">졸업생 인증 (졸업증명서)</h2>
            <p className="text-xs text-slate-600">로그인 계정: <strong>{user?.email}</strong></p>
            <input
              value={stuNickname}
              onChange={(e) => setStuNickname(e.target.value)}
              placeholder="활동 닉네임 (예: 영암선배14)"
              className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm text-slate-900 bg-white placeholder:text-slate-400"
            />
            <input
              value={stuDept}
              onChange={(e) => setStuDept(e.target.value)}
              placeholder="출신 학과명 (예: 산업경영공학과)"
              className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm text-slate-900 bg-white placeholder:text-slate-400"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                value={stuName}
                onChange={(e) => setStuName(e.target.value)}
                placeholder="성명 (실명 비공개)"
                className="border border-slate-300 rounded-xl px-3 py-2.5 text-sm text-slate-900 bg-white placeholder:text-slate-400"
              />
              <input
                value={stuNumber}
                onChange={(e) => setStuNumber(e.target.value)}
                placeholder="학번 8자리 (선택)"
                className="border border-slate-300 rounded-xl px-3 py-2.5 text-sm text-slate-900 bg-white placeholder:text-slate-400"
              />
            </div>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setStuFile(e.target.files?.[0] || null)}
              className="w-full text-xs text-slate-900 bg-white border border-dashed border-[#D92027] rounded-xl p-3"
            />
            {ocrStatus && (
              <p className={`text-xs font-bold ${ocrStatus.startsWith('✓') ? 'text-emerald-700' : 'text-[#D92027]'}`}>
                {ocrStatus}
              </p>
            )}
            <button
              disabled={isLoading}
              onClick={() => handleVerifyDocument('alumni')}
              className="w-full py-3.5 rounded-xl bg-[#D92027] text-white text-sm font-extrabold"
            >
              {isLoading ? '판독 및 대조 중...' : '졸업증명서 판독 및 인증 완료'}
            </button>
          </main>
        )}

        {/* ===== 7. 내 활동/계정 전용 페이지 ===== */}
        {view === 'account' && (
          <main className="p-5 space-y-3">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="text-lg font-extrabold text-[#103575]">내 활동 · 계정</h2>
              <button onClick={() => setView('home')} className="text-xs font-bold text-slate-500">← 홈으로</button>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4 text-sm text-slate-800 space-y-2 shadow-sm">
              <p><strong>표시 이름:</strong> <span className="text-[#1B56B8] font-bold">{formatDisplayName(profile)}</span></p>
              <p><strong>이메일:</strong> {user?.email}</p>
              <p><strong>권한:</strong> {profile?.role || 'USER'}</p>
              <p><strong>인증 상태:</strong> {profile?.is_verified ? '인증 완료' : '미인증'}</p>
            </div>
            <button onClick={() => setView('photo_guide')} className="w-full py-3 rounded-xl bg-blue-50 text-[#1B56B8] text-sm font-bold border border-blue-200">
              영수증·사진 인증 안내
            </button>
            <button onClick={() => setView('guide')} className="w-full py-3 rounded-xl bg-amber-100 text-amber-900 text-sm font-bold">
              사용법 가이드 보기
            </button>
            <button onClick={() => setView('privacy')} className="w-full py-3 rounded-xl bg-white border border-slate-300 text-slate-800 text-sm font-bold">
              개인정보 처리방침 보기
            </button>
            <button onClick={() => setView('terms')} className="w-full py-3 rounded-xl bg-slate-200 text-slate-800 text-sm font-bold">
              이용약관 보기
            </button>
            <button onClick={handleLogout} className="w-full py-3 rounded-xl bg-slate-800 text-white text-sm font-bold">
              로그아웃
            </button>
          </main>
        )}

        {/* ===== 8. 사용법 가이드 & 영수증·사진 안내 ===== */}
        {view === 'guide' && (
          <main className="p-5 space-y-3.5">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="text-lg font-extrabold text-[#103575]">로그인 방법 · 사용법 가이드</h2>
              <button onClick={() => setView('home')} className="text-xs font-bold text-slate-500">← 홈으로</button>
            </div>
            <div className="bg-blue-50 p-4 rounded-2xl text-xs text-slate-700 leading-relaxed space-y-1.5">
              <p className="font-extrabold text-[#103575] text-sm">Step 1. Google 로그인 및 본인 인증</p>
              <p>• <strong>재학생:</strong> 학교 계정(<strong>@sungkyul.ac.kr</strong>) 로그인 → 닉네임·학과·이름·학번 입력 및 모바일 ID 사진 업로드</p>
              <p>• <strong>졸업생:</strong> 일반 Google 계정 로그인 → 닉네임·학과·이름 입력 및 졸업증명서 사진 업로드</p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-200 text-xs text-slate-700 leading-relaxed space-y-1.5">
              <p className="font-extrabold text-slate-900 text-sm">Step 2. 교통비 지원 요청 & 도착 인증</p>
              <p>• 홈 화면 <strong>[+ 요청글 쓰기]</strong>에서 이동 경로, 금액, 계좌를 간편 등록하세요.</p>
              <p>• 도착 후 본인 글의 <strong>[도착 인증·후기 작성]</strong>에서 증빙 사진 3장과 감사 인사를 제출합니다.</p>
            </div>
            <button
              onClick={() => setView('photo_guide')}
              className="w-full py-3 rounded-xl bg-[#1B56B8] text-white text-sm font-bold"
            >
              영수증·사진 인증 상세 안내 보기
            </button>
          </main>
        )}

        {view === 'photo_guide' && (
          <PhotoGuideView
            onBack={() => setView('home')}
            onOpenPrivacy={() => setView('privacy')}
          />
        )}

        {/* ===== 9. 개인정보 처리방침 전용 페이지 (제1조~제10조 및 표 전체 포함) ===== */}
        {view === 'privacy' && (
          <main className="p-4 space-y-4 pb-10">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h2 className="text-lg font-extrabold text-[#103575]">개인정보 처리방침</h2>
                <p className="text-[11px] text-slate-500 mt-0.5">시행일: 2027년 1월 1일</p>
              </div>
              <button onClick={() => setView('home')} className="text-xs font-bold text-slate-500">← 홈으로</button>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 text-[12px] text-slate-700 leading-relaxed space-y-4 shadow-sm">
              <p>
                ‘성결대학교 학생총회 교통비 지원 플랫폼(靈岩聖潔)’(이하 ‘서비스’)의 운영자는 「개인정보 보호법」 제30조에 따라
                이용자의 개인정보를 보호하고 이와 관련한 고충을 신속하고 원활하게 처리하기 위하여 다음과 같이 개인정보 처리방침을
                수립·공개합니다. 본 서비스는 성결대학교의 공식 서비스가 아니며, 재학생이 자발적으로 운영하는 비영리 지원 플랫폼입니다.
              </p>

              <section className="space-y-1.5">
                <h3 className="text-[13px] font-extrabold text-[#103575]">제1조(처리 목적)</h3>
                <p>운영자는 다음 각 호의 목적으로만 개인정보를 처리하며, 목적이 변경되는 경우 사전에 고지하고 「개인정보 보호법」 제18조에 따라 별도의 동의를 받습니다.</p>
                <ol className="list-decimal list-inside space-y-0.5 text-[11.5px]">
                  <li>Google 계정을 이용한 로그인, 재학생·졸업생 자격 확인 및 계정 관리</li>
                  <li>교통비 지원 요청의 게시, 선후배 간 1:1 매칭, 직접 송금 및 입금 확인</li>
                  <li>무료 카풀(동승 희망·태워 주기) 상대방 매칭 및 연락</li>
                  <li>선결제 공지, 응원 및 감사 인사 게시 기능의 제공</li>
                  <li>영수증 재사용, 명의·계좌 도용, 거짓 송금, 위·변조 이미지 등 부정 이용 방지</li>
                  <li>이용자 문의 답변, 오류 수정 및 정보주체 권리 행사의 처리</li>
                  <li>인증 사진 미제출, 송금 분쟁, 부정 이용 의심 시 사실 확인 및 연락</li>
                </ol>
              </section>

              <section className="space-y-2">
                <h3 className="text-[13px] font-extrabold text-[#103575]">제2조(처리 항목 및 법적 근거)</h3>
                <p className="text-[11.5px]">① 운영자가 처리하는 개인정보 항목과 「개인정보 보호법」상 근거는 다음 표와 같습니다. (‘동의’는 제15조 제1항 제1호, ‘정당한 이익’은 제15조 제1항 제6호)</p>
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-[11px] text-left border-collapse">
                    <thead className="bg-slate-100 text-slate-800">
                      <tr>
                        <th className="p-2 border-b border-slate-200 w-24">구분</th>
                        <th className="p-2 border-b border-slate-200">처리 항목</th>
                        <th className="p-2 border-b border-slate-200 w-16">법적 근거</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      <tr>
                        <td className="p-2 font-bold">로그인</td>
                        <td className="p-2">이메일 주소, Google 계정 식별값 (@sungkyul.ac.kr 학교 메일 및 일반 Google 메일)</td>
                        <td className="p-2">동의</td>
                      </tr>
                      <tr>
                        <td className="p-2 font-bold">재학생 인증</td>
                        <td className="p-2">닉네임, 성명, 학번(8자리), 학과명, 모바일 ID 등 학생증 화면/사진(판독 후 미저장)</td>
                        <td className="p-2">동의</td>
                      </tr>
                      <tr>
                        <td className="p-2 font-bold">졸업생 인증</td>
                        <td className="p-2">닉네임, 성명, 출신 학과명, 학번(선택), 졸업증명서 사진(판독 후 미저장)</td>
                        <td className="p-2">동의</td>
                      </tr>
                      <tr>
                        <td className="p-2 font-bold">교통비 지원 요청</td>
                        <td className="p-2">작성자 표기(닉네임·학과 XX학번), 교통수단, 이동 경로, 예상 금액, 은행명, 계좌번호, 요청 메시지, 결제 영수증, 현장·도착 사진</td>
                        <td className="p-2">동의</td>
                      </tr>
                      <tr>
                        <td className="p-2 font-bold">무료 카풀</td>
                        <td className="p-2">작성자 표기, 출발지, 도착지, 희망 시간, 한마디</td>
                        <td className="p-2">동의</td>
                      </tr>
                      <tr>
                        <td className="p-2 font-bold">응원·감사 인사</td>
                        <td className="p-2">작성자 표기, 작성 내용, 작성 시각</td>
                        <td className="p-2">동의</td>
                      </tr>
                      <tr>
                        <td className="p-2 font-bold">부정 이용 방지·관리</td>
                        <td className="p-2">동의 기록, 요청·매칭·송금 상태 기록, 비정상 접근 기록, 운영진 처리 기록</td>
                        <td className="p-2">정당한 이익</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <p className="text-[11.5px]">② 본 서비스는 이용자의 실명을 다른 이용자에게 공개하지 않으며, 닉네임과 학과·학번(예: 닉네임 (컴퓨터공학과 25학번)) 형태로만 표기합니다.</p>
                <p className="text-[11.5px]">③ 이용자는 개인정보 수집·이용에 대한 동의를 거부할 수 있으나, 거부할 경우 해당 기능(지원 요청, 매칭, 카풀 등)의 이용이 제한됩니다.</p>
              </section>

              <section className="space-y-2">
                <h3 className="text-[13px] font-extrabold text-[#103575]">제3조(공개 범위 및 제3자 제공)</h3>
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-[11px] text-left border-collapse">
                    <thead className="bg-slate-100 text-slate-800">
                      <tr>
                        <th className="p-2 border-b border-slate-200 w-24">제공받는 자</th>
                        <th className="p-2 border-b border-slate-200">제공(공개) 항목</th>
                        <th className="p-2 border-b border-slate-200 w-28">이용 목적 및 기간</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      <tr>
                        <td className="p-2 font-bold">전체 이용자</td>
                        <td className="p-2">지원 요청 건수, 누적 후원 합계, 응원·감사 인사, 작성자 표기</td>
                        <td className="p-2">플랫폼 현황 확인 (서비스 종료 시까지)</td>
                      </tr>
                      <tr>
                        <td className="p-2 font-bold">로그인 회원</td>
                        <td className="p-2">요청 경로, 교통수단, 금액, 메시지, 카풀 출발·도착지·시간·한마디</td>
                        <td className="p-2">요청 확인 및 카풀 매칭 (게시 중)</td>
                      </tr>
                      <tr>
                        <td className="p-2 font-bold">1:1 매칭된 상대방</td>
                        <td className="p-2">은행명, 계좌번호, 예금주 표기(재학생 외 일부 가림), 증빙 사진</td>
                        <td className="p-2">직접 송금 및 입금 확인 (매칭 시 5분간)</td>
                      </tr>
                      <tr>
                        <td className="p-2 font-bold">운영진</td>
                        <td className="p-2">인증 신청 정보, 판독 실패 사진, 신고·분쟁 기록, 사실 확인용 학교 메일</td>
                        <td className="p-2">인증 확인, 부정 이용 방지, 분쟁 해결</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-[13px] font-extrabold text-[#103575]">제4조(보유 기간 및 파기)</h3>
                <ol className="list-decimal list-inside space-y-0.5 text-[11.5px]">
                  <li>자동 판독(OCR)에 성공한 학생증·졸업증명서 이미지: 판독 즉시 파기(서버 미저장)</li>
                  <li>계좌번호: 지원 요청 완료 및 입금 확인 후 24시간 이내 파기</li>
                  <li>영수증, 현장 사진, 도착 사진, 일반 이용 기록: 학생총회 종료일 오후 11시 59분 파기</li>
                  <li>부정수급 의심·송금 분쟁·판독 실패 자료: 해결 시까지(늦어도 종료 후 30일 이내 파기)</li>
                </ol>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-[13px] font-extrabold text-[#103575]">제5조(처리 위탁 및 국외 이전)</h3>
                <p className="text-[11.5px]">서비스는 Supabase, Inc.(DB·인증 저장), Vercel Inc.(웹 호스팅), Google LLC(OAuth 로그인)를 이용하며, 클라우드 인프라 특성상 미국 등 글로벌 리전으로 이전·처리될 수 있습니다.</p>
              </section>

              <section className="space-y-1.5">
                <h3 className="text-[13px] font-extrabold text-[#103575]">제6조~제10조 (권리 행사 및 보호책임자)</h3>
                <p className="text-[11.5px]">• 이용자는 언제든지 개인정보 열람·정정·삭제·처리정지 및 동의 철회를 요구할 수 있으며, 운영자는 10일 이내에 조치합니다.</p>
                <p className="text-[11.5px]">• 주민등록번호, 카드번호, 전화번호, 타인의 얼굴, 상세 주소(동·호수)는 반드시 가린 뒤 제출해야 합니다.</p>
                <p className="text-[11.5px]">• 개인정보 침해신고센터: 국번 없이 118 (privacy.kisa.or.kr) / 분쟁조정위원회: 1833-6972</p>
              </section>
            </div>
          </main>
        )}

        {/* ===== 10. 이용약관 전용 페이지 (제1조 ~ 제15조 전문) ===== */}
        {view === 'terms' && (
          <main className="p-4 space-y-4 pb-10">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h2 className="text-lg font-extrabold text-[#103575]">이용약관 (제1조 ~ 제15조)</h2>
                <p className="text-[11px] text-slate-500 mt-0.5">시행일: 2027년 1월 1일</p>
              </div>
              <button onClick={() => setView('home')} className="text-xs font-bold text-slate-500">
                ← 홈으로
              </button>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 text-[12px] text-slate-700 leading-relaxed space-y-3.5 shadow-sm">
              <section className="space-y-1">
                <h3 className="text-[13px] font-extrabold text-[#103575]">제1조(목적)</h3>
                <p>
                  본 약관은 성결대학교 학생총회 참석을 위한 재학생 교통비 지원 및 선후배 간 1:1 매칭 플랫폼
                  ‘靈岩聖潔’(이하 ‘서비스’)의 이용 조건, 절차 및 이용자와 운영자의 권리·의무를 규정함을 목적으로 합니다.
                </p>
              </section>

              <section className="space-y-1">
                <h3 className="text-[13px] font-extrabold text-[#103575]">제2조(용어의 정의)</h3>
                <ol className="list-decimal list-inside space-y-0.5 text-[11.5px]">
                  <li>‘운영자’란 본 서비스를 자발적으로 개설·관리하는 성결대학교 재학생 운영진을 말합니다.</li>
                  <li>‘재학생’이란 @sungkyul.ac.kr 계정 로그인 및 모바일 ID 인증을 마친 이용자를 말합니다.</li>
                  <li>‘졸업생’이란 일반 Google 계정 로그인 및 졸업증명서 인증을 마친 동문 이용자를 말합니다.</li>
                </ol>
              </section>

              <section className="space-y-1">
                <h3 className="text-[13px] font-extrabold text-[#103575]">제3조(운영자의 지위 및 비공식성)</h3>
                <p>
                  본 서비스는 성결대학교의 공식 사이트가 아닌 비영리·자율 운영 플랫폼입니다. 운영자는 후원금을
                  직접 보관·예치·중개하지 않으며, 이용자 간 직접 송금에 필요한 정보만 1:1로 연결합니다.
                </p>
              </section>

              <section className="space-y-1">
                <h3 className="text-[13px] font-extrabold text-[#103575]">제4조(회원 가입 및 본인 인증)</h3>
                <p>
                  이용자는 활동 닉네임·학과명·성명·학번을 입력하고 증빙 이미지(모바일 ID 또는 졸업증명서)를 제출하여
                  자동 텍스트 판독(OCR)을 통과해야 합니다. 타인의 신분증·증명서를 도용할 수 없으며, 판독에 성공한
                  인증 이미지는 서버에 저장하지 않고 즉시 파기합니다.
                </p>
              </section>

              <section className="space-y-1">
                <h3 className="text-[13px] font-extrabold text-[#103575]">제5조(표시 이름)</h3>
                <p>
                  서비스 내에서는 실명을 다른 이용자에게 공개하지 않으며, 이용자가 설정한 닉네임과 학과·학번
                  (예: 닉네임 (컴퓨터공학과 25학번)) 형태로만 표시합니다.
                </p>
              </section>

              <section className="space-y-1">
                <h3 className="text-[13px] font-extrabold text-[#103575]">제6조(교통비 지원 요청 및 증빙 기준)</h3>
                <p>
                  재학생은 이동 경로, 실제 예상 금액, 본인 명의 계좌를 등록하여 지원 요청을 할 수 있으며, 도착 후
                  3종의 증빙 사진(총회 현장 인증샷, 결제 완료 영수증, 도착 지점 인증)과 감사 인사를 제출해야 합니다.
                  예상 요금 화면, 낮은 해상도의 사진, 중복 영수증 등 안내 기준에 미달하는 자료는 자동 또는 운영진 확인을 통해 반려됩니다.
                </p>
              </section>

              <section className="space-y-1">
                <h3 className="text-[13px] font-extrabold text-[#103575]">제7조(1:1 매칭 및 직접 송금)</h3>
                <p>
                  후원 매칭은 졸업생(선배) 계정에 한해 가능합니다. 매칭이 성립되면 요청자의 계좌 정보가 5분간
                  공개되며, 5분 이내에 송금이 확인되지 않을 경우 매칭이 자동 해제될 수 있습니다.
                </p>
              </section>

              <section className="space-y-1">
                <h3 className="text-[13px] font-extrabold text-[#103575]">제8조(무료 동승의 원칙)</h3>
                <p>
                  카풀(동승 지원)은 순수한 호의에 기반한 무료 동승만을 원칙으로 하며, 어떠한 경우에도 금전적
                  대가나 유류비 분담 등을 요구할 수 없습니다. 동일 권한(재학생↔재학생, 졸업생↔졸업생) 간 매칭은 제한됩니다.
                </p>
              </section>

              <section className="space-y-1">
                <h3 className="text-[13px] font-extrabold text-[#103575]">제9조(선결제 공유)</h3>
                <p>
                  선결제 기능은 인근 매장에 직접 결제한 동문의 공유 안내용이며, 운영자는 매장과의 결제·환불·품질
                  분쟁에 관여하지 않습니다.
                </p>
              </section>

              <section className="space-y-1">
                <h3 className="text-[13px] font-extrabold text-[#103575]">제10조(금지 행위)</h3>
                <ol className="list-decimal list-inside space-y-0.5 text-[11.5px]">
                  <li>타인의 모바일 ID, 졸업증명서, 영수증, 계좌번호 도용 및 위·변조 행위</li>
                  <li>동일 영수증 중복 신청 및 허위 지원 요청</li>
                  <li>매칭 시 공개된 상대방 계좌번호·사진의 무단 캡처, 저장, 외부 유포</li>
                  <li>카풀 유상 운송 요구, 욕설·비방·광고 등 커뮤니티 질서를 해치는 행위</li>
                </ol>
              </section>

              <section className="space-y-1">
                <h3 className="text-[13px] font-extrabold text-[#103575]">제11조(이용 제한)</h3>
                <p>
                  제10조의 금지 행위가 확인될 경우 운영자는 사전 통지 없이 해당 게시물 삭제, 매칭 취소 및 계정
                  영구 이용 제한 조치를 할 수 있습니다.
                </p>
              </section>

              <section className="space-y-1">
                <h3 className="text-[13px] font-extrabold text-[#103575]">제12조(개인정보의 보호)</h3>
                <p>
                  운영자는 이용자의 개인정보를 최소한으로 수집·이용하며, 세부 사항은 별도의 ‘개인정보 처리방침’에 따릅니다.
                </p>
                <button
                  onClick={() => setView('privacy')}
                  className="text-[11.5px] font-bold text-[#1B56B8] underline underline-offset-2"
                >
                  개인정보 처리방침 보기 →
                </button>
              </section>

              <section className="space-y-1">
                <h3 className="text-[13px] font-extrabold text-[#103575]">제13조(면책 조항)</h3>
                <p>
                  운영자는 이용자 간 직접 송금 과정에서의 착오송금·미입금, 카풀 이용 중 발생한 교통사고 및 개인 간
                  분쟁에 대하여 법적 책임을 지지 않습니다.
                </p>
              </section>

              <section className="space-y-1">
                <h3 className="text-[13px] font-extrabold text-[#103575]">제14조(서비스의 중단 및 종료)</h3>
                <p>
                  본 서비스는 학생총회 기간 중 운영되며, 행사 종료 후 운영자의 공지에 따라 종료되고 개인정보는
                  개인정보 처리방침의 파기 일정에 따라 지체 없이 파기됩니다.
                </p>
              </section>

              <section className="space-y-1">
                <h3 className="text-[13px] font-extrabold text-[#103575]">제15조(약관의 개정)</h3>
                <p>
                  운영자는 필요한 경우 관련 법령을 위반하지 않는 범위에서 본 약관을 개정할 수 있으며, 개정 시 서비스
                  내 화면을 통해 공지합니다.
                </p>
              </section>
            </div>
          </main>
        )}

        {/* 하단 탭 바 */}
        <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[460px] bg-white border-t border-slate-200 flex justify-around py-2.5 z-30">
          <button
            onClick={() => setView('home')}
            className={`flex flex-col items-center gap-1 text-[11px] font-bold transition ${view === 'home' ? 'text-[#1B56B8]' : 'text-slate-500'}`}
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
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
            className={`flex flex-col items-center gap-1 text-[11px] font-bold transition ${view === 'account' || view === 'login' ? 'text-[#1B56B8]' : 'text-slate-500'}`}
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
            </svg>
            내 활동
          </button>
        </nav>
      </div>
    </div>
  );
}