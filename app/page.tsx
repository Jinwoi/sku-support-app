'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@supabase/supabase-js';
import Tesseract from 'tesseract.js';
import PhotoGuideView from './components/PhotoGuideView';
import PrepayGuideView from './components/PrepayGuideView';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const BANKS = [
  '카카오뱅크', '토스뱅크', '케이뱅크', '국민은행', '신한은행', '우리은행',
  '하나은행', '농협은행', '기업은행', 'SC제일은행', '한국씨티은행',
  'iM뱅크(대구)', '부산은행', '경남은행', '광주은행', '전북은행', '제주은행',
  '수협은행', '새마을금고', '신협', '우체국', '산업은행',
];

const SKUA_CANDIDATES = [
  '/skua.png',
  '/skua.jpg',
  '/skua.jpeg',
  '/skua.webp',
  '/skua.PNG',
  '/skua.JPG',
  '/skua.JPEG',
];

const REQUESTS_PAGE_SIZE = 20;
const CHEERS_PAGE_SIZE = 30;
const CARPOOLS_PAGE_SIZE = 20;
const PREPAYS_PAGE_SIZE = 12;

// 공개 목록에서는 계좌 컬럼(bank_name, account_number) 제외 + 증빙 사진 URL 포함
const REQUEST_PUBLIC_COLUMNS =
  'id, user_id, author_name, transport, route, fare, message, status, matched_by, matched_by_id, matched_at, created_at, venue_image_url, receipt_image_url, arrival_image_url';

const CARPOOL_COLUMNS =
  'id, user_id, author_name, role, carpool_type, departure, destination, depart_time, message, status, matched_by, created_at';

const PREPAY_COLUMNS =
  'id, user_id, author_name, store_name, item_info, amount, keyword, message, store_image_url, receipt_image_url, likes, status, created_at';

const CHEER_COLUMNS = 'id, user_id, author_name, content, created_at';

type PageView =
  | 'home'
  | 'write'
  | 'carpool'
  | 'prepay'
  | 'login'
  | 'verify_student'
  | 'verify_alumni'
  | 'account'
  | 'guide'
  | 'photo_guide'
  | 'prepay_guide'
  | 'terms'
  | 'privacy';

interface HomeStats {
  request_count: number;
  done_count: number;
  total_delivered: number;
  carpool_count: number;
  prepay_count: number;
  cheer_count: number;
}

function maskName(name?: string) {
  const n = (name || '익명').trim();
  if (n.length <= 1) return n;
  if (n.length === 2) return `${n[0]}ㅇ`;
  return `${n[0]}${'ㅇ'.repeat(n.length - 2)}${n[n.length - 1]}`;
}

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

function formatRelativeTime(iso?: string) {
  if (!iso) return '방금 전';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '방금 전';
  const diffMin = Math.floor((Date.now() - date.getTime()) / 60000);
  if (diffMin < 1) return '방금 전';
  if (diffMin < 60) return `${diffMin}분 전`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}시간 전`;
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const hashBuf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function compressImageToBlob(file: File, maxWidth = 900, quality = 0.75): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob) {
              reject(new Error('이미지 압축에 실패했습니다.'));
              return;
            }
            resolve(blob);
          },
          'image/jpeg',
          quality
        );
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(objectUrl);
      reject(err);
    };
    img.src = objectUrl;
  });
}

async function uploadPrepayImage(
  file: File,
  folder: 'store' | 'receipt',
  userId: string
): Promise<string> {
  const blob = await compressImageToBlob(file, 900, 0.75);
  const randomId = Math.random().toString(36).slice(2, 10);
  const path = `${folder}/${userId}-${Date.now()}-${randomId}.jpg`;
  const { error } = await supabase.storage
    .from('prepay-images')
    .upload(path, blob, {
      contentType: 'image/jpeg',
      cacheControl: '31536000',
      upsert: false,
    });
  if (error) throw error;
  return supabase.storage.from('prepay-images').getPublicUrl(path).data.publicUrl;
}

async function uploadProofImage(
  file: File,
  folder: 'venue' | 'receipt' | 'arrival',
  userId: string
): Promise<string> {
  const blob = await compressImageToBlob(file, 900, 0.75);
  const randomId = Math.random().toString(36).slice(2, 8);
  const path = `${folder}/${userId}-${Date.now()}-${randomId}.jpg`;
  const { error } = await supabase.storage
    .from('proof-images')
    .upload(path, blob, {
      contentType: 'image/jpeg',
      cacheControl: '31536000',
      upsert: false,
    });
  if (error) throw error;
  return supabase.storage.from('proof-images').getPublicUrl(path).data.publicUrl;
}

function MobileIdMockup() {
  const [skuaIdx, setSkuaIdx] = useState(0);
  const hasSkua = skuaIdx < SKUA_CANDIDATES.length;

  return (
    <div className="rounded-2xl border border-slate-200 bg-[#f4f8fc] p-4 space-y-2.5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-extrabold text-[#103575]">모바일 ID 스크린샷 예시</p>
        <span className="text-[10px] font-bold bg-blue-100 text-[#1B56B8] px-2 py-0.5 rounded-full">
          전자출결 앱
        </span>
      </div>

      <div className="mx-auto max-w-[270px] rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden text-center">
        <div className="h-2 bg-gradient-to-r from-[#57a6cf] to-[#3f8ab6]" />
        <div className="p-4 space-y-2.5">
          <div>
            <p className="text-[15px] font-black text-slate-900 leading-tight">학생증</p>
            <p className="text-[10.5px] font-bold text-slate-500">Mobile ID</p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 items-center bg-slate-50 border border-slate-200 rounded-xl p-2.5">
            {hasSkua ? (
              <img
                src={SKUA_CANDIDATES[skuaIdx]}
                alt="성결대학교 마스코트 스쿠아"
                onError={() => setSkuaIdx((i) => i + 1)}
                className="w-20 h-24 object-contain mx-auto rounded-lg bg-[#0d1b3e] p-1"
              />
            ) : (
              <div className="w-20 h-24 mx-auto rounded-lg bg-[#0d1b3e] text-white/90 text-[10px] font-bold flex items-center justify-center leading-snug px-1">
                public/
                <br />
                skua.png
                <br />
                확인
              </div>
            )}

            <div className="flex flex-col items-center justify-center gap-1">
              <span className="text-[10px] font-black text-slate-800 tracking-wide">
                12:00:00
              </span>
              <div className="bg-white border border-slate-200 rounded p-1">
                <svg
                  viewBox="0 0 21 21"
                  aria-label="예시용 QR 코드 영역"
                  shapeRendering="crispEdges"
                  className="w-[68px] h-[68px] block"
                >
                  <rect width="21" height="21" fill="#ffffff" />
                  <rect x="0" y="0" width="7" height="7" fill="#111827" />
                  <rect x="1" y="1" width="5" height="5" fill="#ffffff" />
                  <rect x="2" y="2" width="3" height="3" fill="#111827" />
                  <rect x="14" y="0" width="7" height="7" fill="#111827" />
                  <rect x="15" y="1" width="5" height="5" fill="#ffffff" />
                  <rect x="16" y="2" width="3" height="3" fill="#111827" />
                  <rect x="0" y="14" width="7" height="7" fill="#111827" />
                  <rect x="1" y="15" width="5" height="5" fill="#ffffff" />
                  <rect x="2" y="16" width="3" height="3" fill="#111827" />
                  <g fill="#111827">
                    <rect x="8" y="6" width="1" height="1" />
                    <rect x="10" y="6" width="1" height="1" />
                    <rect x="12" y="6" width="1" height="1" />
                    <rect x="6" y="8" width="1" height="1" />
                    <rect x="6" y="10" width="1" height="1" />
                    <rect x="6" y="12" width="1" height="1" />
                    <rect x="9" y="0" width="2" height="1" />
                    <rect x="8" y="1" width="1" height="2" />
                    <rect x="11" y="1" width="2" height="1" />
                    <rect x="9" y="3" width="2" height="1" />
                    <rect x="12" y="3" width="1" height="2" />
                    <rect x="8" y="4" width="1" height="1" />
                    <rect x="10" y="5" width="2" height="1" />
                    <rect x="0" y="8" width="2" height="1" />
                    <rect x="3" y="8" width="2" height="1" />
                    <rect x="1" y="9" width="2" height="1" />
                    <rect x="4" y="9" width="1" height="2" />
                    <rect x="0" y="10" width="1" height="2" />
                    <rect x="2" y="10" width="1" height="1" />
                    <rect x="2" y="11" width="2" height="1" />
                    <rect x="5" y="11" width="1" height="1" />
                    <rect x="1" y="12" width="1" height="1" />
                    <rect x="4" y="12" width="2" height="1" />
                    <rect x="14" y="8" width="2" height="1" />
                    <rect x="17" y="8" width="1" height="2" />
                    <rect x="19" y="8" width="2" height="1" />
                    <rect x="15" y="9" width="1" height="1" />
                    <rect x="18" y="9" width="1" height="1" />
                    <rect x="14" y="10" width="1" height="2" />
                    <rect x="16" y="10" width="1" height="1" />
                    <rect x="19" y="10" width="1" height="1" />
                    <rect x="15" y="11" width="2" height="1" />
                    <rect x="18" y="11" width="2" height="1" />
                    <rect x="14" y="12" width="1" height="1" />
                    <rect x="17" y="12" width="1" height="1" />
                    <rect x="20" y="12" width="1" height="1" />
                    <rect x="8" y="8" width="1" height="1" />
                    <rect x="10" y="8" width="2" height="1" />
                    <rect x="13" y="8" width="1" height="2" />
                    <rect x="9" y="9" width="1" height="2" />
                    <rect x="11" y="9" width="1" height="1" />
                    <rect x="8" y="10" width="1" height="1" />
                    <rect x="11" y="10" width="2" height="1" />
                    <rect x="9" y="11" width="2" height="1" />
                    <rect x="12" y="11" width="1" height="1" />
                    <rect x="8" y="12" width="2" height="1" />
                    <rect x="11" y="12" width="1" height="1" />
                    <rect x="13" y="12" width="1" height="1" />
                    <rect x="8" y="13" width="1" height="1" />
                    <rect x="10" y="13" width="1" height="2" />
                    <rect x="12" y="13" width="2" height="1" />
                    <rect x="15" y="13" width="2" height="1" />
                    <rect x="18" y="13" width="1" height="1" />
                    <rect x="20" y="13" width="1" height="2" />
                    <rect x="9" y="14" width="1" height="1" />
                    <rect x="11" y="14" width="1" height="1" />
                    <rect x="14" y="14" width="1" height="2" />
                    <rect x="16" y="14" width="2" height="1" />
                    <rect x="19" y="14" width="1" height="1" />
                    <rect x="8" y="15" width="2" height="1" />
                    <rect x="12" y="15" width="1" height="1" />
                    <rect x="15" y="15" width="1" height="1" />
                    <rect x="17" y="15" width="1" height="2" />
                    <rect x="19" y="15" width="2" height="1" />
                    <rect x="9" y="16" width="2" height="1" />
                    <rect x="13" y="16" width="2" height="1" />
                    <rect x="16" y="16" width="1" height="1" />
                    <rect x="18" y="16" width="1" height="1" />
                    <rect x="20" y="16" width="1" height="1" />
                    <rect x="8" y="17" width="1" height="2" />
                    <rect x="10" y="17" width="2" height="1" />
                    <rect x="14" y="17" width="2" height="1" />
                    <rect x="17" y="17" width="2" height="1" />
                    <rect x="19" y="17" width="1" height="2" />
                    <rect x="11" y="18" width="1" height="1" />
                    <rect x="13" y="18" width="1" height="2" />
                    <rect x="15" y="18" width="2" height="1" />
                    <rect x="18" y="18" width="1" height="1" />
                    <rect x="8" y="19" width="2" height="1" />
                    <rect x="11" y="19" width="2" height="1" />
                    <rect x="14" y="19" width="1" height="1" />
                    <rect x="16" y="19" width="1" height="2" />
                    <rect x="20" y="19" width="1" height="1" />
                    <rect x="9" y="20" width="1" height="1" />
                    <rect x="12" y="20" width="1" height="1" />
                    <rect x="15" y="20" width="2" height="1" />
                    <rect x="18" y="20" width="2" height="1" />
                  </g>
                </svg>
              </div>
              <span className="text-[9px] text-slate-400">QR 코드(예시)</span>
            </div>
          </div>
        </div>

        <div className="bg-[#5f96f2] py-1 text-right pr-3 text-[11px] font-bold text-white tracking-wider">
          00000000
        </div>

        <div className="p-4 pt-3 space-y-2">
          <div className="space-y-0.5">
            <p className="text-sm font-black text-slate-900">스쿠아</p>
            <p className="text-xs font-bold text-slate-700">00000000</p>
            <p className="text-[11px] font-semibold text-slate-500">경영학과[재]</p>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-center gap-1.5">
            <img src="/sku-logo.png" alt="" className="w-5 h-5 object-contain" />
            <div className="text-left leading-none">
              <p className="text-[12px] font-black text-[#103575] tracking-tight">성결대학교</p>
              <p className="text-[7px] font-bold text-[#1B56B8] tracking-wide">
                SUNGKYUL UNIVERSITY
              </p>
            </div>
          </div>
        </div>
      </div>

      <p className="text-[10.5px] text-slate-500 text-center leading-relaxed">
        얼굴·생년월일은 가린 뒤 업로드해 주세요. 웹메일 인증은{' '}
        <Link href="/verify" className="font-bold text-[#1B56B8] underline underline-offset-2">
          교내 웹메일 OTP 페이지
        </Link>
        에서 즉시 완료할 수 있습니다.
      </p>
    </div>
  );
}

export default function HomePage() {
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [view, setView] = useState<PageView>('home');

  const [homeStats, setHomeStats] = useState<HomeStats>({
    request_count: 0,
    done_count: 0,
    total_delivered: 0,
    carpool_count: 0,
    prepay_count: 0,
    cheer_count: 0,
  });

  const [requests, setRequests] = useState<any[]>([]);
  const [hasMoreRequests, setHasMoreRequests] = useState(false);
  const [cheers, setCheers] = useState<any[]>([]);
  const [hasMoreCheers, setHasMoreCheers] = useState(false);
  const [carpools, setCarpools] = useState<any[]>([]);
  const [hasMoreCarpools, setHasMoreCarpools] = useState(false);
  const [prepays, setPrepays] = useState<any[]>([]);
  const [hasMorePrepays, setHasMorePrepays] = useState(false);

  const carpoolsLoadedRef = useRef(false);
  const prepaysLoadedRef = useRef(false);
  const likingIdsRef = useRef<Set<string>>(new Set());

  const [reqFilter, setReqFilter] = useState<'ALL' | '교통' | '기타'>('ALL');
  const [cheerInput, setCheerInput] = useState('');

  // OCR 본인 확인 인증 상태
  const [stuNickname, setStuNickname] = useState('');
  const [stuName, setStuName] = useState('');
  const [stuDept, setStuDept] = useState('');
  const [stuNumber, setStuNumber] = useState('');
  const [stuFile, setStuFile] = useState<File | null>(null);
  const [ocrStatus, setOcrStatus] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // 후불 교통비 정산 요청 작성 상태 (증빙 3종 선 업로드)
  const [transport, setTransport] = useState('버스');
  const [routeText, setRouteText] = useState('');
  const [fare, setFare] = useState('');
  const [bankName, setBankName] = useState('카카오뱅크');
  const [accountNumber, setAccountNumber] = useState('');
  const [writeMsg, setWriteMsg] = useState('');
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

  // 선결제 인증 커뮤니티 전용 상태
  const [likedPrepayIds, setLikedPrepayIds] = useState<string[]>([]);
  const [showPrepayForm, setShowPrepayForm] = useState(false);
  const [ppStore, setPpStore] = useState('');
  const [ppItem, setPpItem] = useState('');
  const [ppAmount, setPpAmount] = useState('');
  const [ppKeyword, setPpKeyword] = useState('');
  const [ppMsg, setPpMsg] = useState('');
  const [ppStoreFile, setPpStoreFile] = useState<File | null>(null);
  const [ppReceiptFile, setPpReceiptFile] = useState<File | null>(null);
  const [ppOcrStatus, setPpOcrStatus] = useState('');

  const isAdmin = profile?.role === 'ADMIN';
  const isStudent = profile?.role === 'STUDENT';
  const isAlumni = profile?.role === 'ALUMNI';
  const isVerified = Boolean(profile?.is_verified) || isAdmin;

  function requireVerified(actionName: string): boolean {
    if (!user) {
      alert(`${actionName}은(는) 로그인 후 이용할 수 있습니다.`);
      setView('login');
      return false;
    }
    if (!isVerified) {
      alert(`${actionName}은(는) 본인 인증 완료 후 이용할 수 있습니다. 인증 화면으로 이동합니다.`);
      const email = (user.email || '').toLowerCase();
      setView(email.endsWith('@sungkyul.ac.kr') ? 'verify_student' : 'verify_alumni');
      return false;
    }
    return true;
  }

  useEffect(() => {
    fetchHomeStats();
    fetchRequests(false);
    fetchCheers(false);

    try {
      const savedLikes = JSON.parse(localStorage.getItem('sku_prepay_likes') || '[]');
      if (Array.isArray(savedLikes)) setLikedPrepayIds(savedLikes);
    } catch {
      // ignore
    }

    supabase.auth.getUser().then(async ({ data }) => {
      if (data.user) {
        setUser(data.user);
        const { data: prof } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', data.user.id)
          .maybeSingle();

        if (prof) {
          setProfile(prof);
          setStuNickname(prof.nickname || '');
          setStuDept(prof.department || '');
          setStuName(prof.name || '');
          setStuNumber(prof.student_id || '');
          if (prof.is_verified && prof.role !== 'ADMIN' && !sessionStorage.getItem('sku_guide_shown')) {
            setView('guide');
            sessionStorage.setItem('sku_guide_shown', '1');
          }
        }

        if (!prof?.is_verified) {
          const email = (data.user.email || '').toLowerCase();
          setView(email.endsWith('@sungkyul.ac.kr') ? 'verify_student' : 'verify_alumni');
        }
      }
    });
  }, []);

  useEffect(() => {
    if (view === 'carpool' && !carpoolsLoadedRef.current) {
      carpoolsLoadedRef.current = true;
      fetchCarpools(false);
    } else if (view === 'prepay' && !prepaysLoadedRef.current) {
      prepaysLoadedRef.current = true;
      fetchPrepays(false);
    }
  }, [view]);

  async function fetchHomeStats() {
    const { data, error } = await supabase.rpc('get_home_stats');
    if (!error && data) {
      setHomeStats({
        request_count: Number(data.request_count || 0),
        done_count: Number(data.done_count || 0),
        total_delivered: Number(data.total_delivered || 0),
        carpool_count: Number(data.carpool_count || 0),
        prepay_count: Number(data.prepay_count || 0),
        cheer_count: Number(data.cheer_count || 0),
      });
    }
  }

  async function fetchRequests(append = false) {
    const from = append ? requests.length : 0;
    const to = from + REQUESTS_PAGE_SIZE - 1;
    const { data, error } = await supabase
      .from('requests')
      .select(REQUEST_PUBLIC_COLUMNS)
      .order('created_at', { ascending: false })
      .range(from, to);

    if (!error && data) {
      setRequests((prev) => (append ? [...prev, ...data] : data));
      setHasMoreRequests(data.length === REQUESTS_PAGE_SIZE);
    }
  }

  async function fetchCheers(append = false) {
    const from = append ? cheers.length : 0;
    const to = from + CHEERS_PAGE_SIZE - 1;
    const { data, error } = await supabase
      .from('cheers')
      .select(CHEER_COLUMNS)
      .order('created_at', { ascending: false })
      .range(from, to);

    if (!error && data) {
      setCheers((prev) => (append ? [...prev, ...data] : data));
      setHasMoreCheers(data.length === CHEERS_PAGE_SIZE);
    }
  }

  async function fetchCarpools(append = false) {
    const from = append ? carpools.length : 0;
    const to = from + CARPOOLS_PAGE_SIZE - 1;
    const { data, error } = await supabase
      .from('carpools')
      .select(CARPOOL_COLUMNS)
      .order('created_at', { ascending: false })
      .range(from, to);

    if (!error && data) {
      setCarpools((prev) => (append ? [...prev, ...data] : data));
      setHasMoreCarpools(data.length === CARPOOLS_PAGE_SIZE);
    }
  }

  async function fetchPrepays(append = false) {
    const from = append ? prepays.length : 0;
    const to = from + PREPAYS_PAGE_SIZE - 1;
    const { data, error } = await supabase
      .from('prepays')
      .select(PREPAY_COLUMNS)
      .order('created_at', { ascending: false })
      .range(from, to);

    if (!error && data) {
      setPrepays((prev) => (append ? [...prev, ...data] : data));
      setHasMorePrepays(data.length === PREPAYS_PAGE_SIZE);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
    setStuNickname('');
    setStuDept('');
    setStuName('');
    setStuNumber('');
    sessionStorage.removeItem('sku_guide_shown');
    setView('home');
    alert('로그아웃 되었습니다.');
  }

  async function handleVerifyDocument(type: 'student' | 'alumni') {
    if (!stuNickname.trim()) {
      alert('사이트에서 활동할 닉네임을 입력해 주세요.');
      return;
    }
    if (!stuDept.trim()) {
      alert('학과명(예: 경영학과)을 입력해 주세요.');
      return;
    }
    if (!stuName.trim()) {
      alert('본인 확인을 위해 실명(성명)을 정확히 입력해 주세요.');
      return;
    }
    if (!stuFile) {
      alert(type === 'student' ? '모바일 ID 스크린샷을 첨부해 주세요.' : '졸업증명서 사진을 첨부해 주세요.');
      return;
    }
    if (type === 'student' && stuNumber.trim().length < 8) {
      alert('학번 8자리(예: 00000000)를 정확히 입력해 주세요.');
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
        const hasConfirmFormat = /[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}/i.test(
          result.data.text || ''
        );
        const hasMinwonInfo =
          text.includes('webminwon') || text.includes('467-8332') || text.includes('성결대학로');

        if (!hasSchool || !hasGrad || !hasName || !hasNumber || (!hasConfirmFormat && !hasMinwonInfo)) {
          setOcrStatus(
            `✗ 반려: 증명서 정보(학교:${hasSchool ? 'O' : 'X'}, 졸업:${hasGrad ? 'O' : 'X'}, 이름:${hasName ? 'O' : 'X'}, 문서확인번호/발급문구:${hasConfirmFormat || hasMinwonInfo ? 'O' : 'X'})가 부족합니다.`
          );
          setIsLoading(false);
          return;
        }
      }

      if (user) {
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
      sessionStorage.setItem('sku_guide_shown', '1');
      setView('guide');
    } catch (err: any) {
      alert('인증 오류: ' + (err.message || '잠시 후 다시 시도해 주세요.'));
    } finally {
      setIsLoading(false);
    }
  }

  // 1) 후불 교통비 정산 요청 등록 (증빙 3종 선 업로드 + 중복 영수증 해시 차단)
  async function handleCreateRequest() {
    if (!requireVerified('후불 교통비 정산 요청')) return;
    if (isAlumni) {
      alert('교통비 지원 요청은 재학생 계정에서만 작성할 수 있습니다.');
      return;
    }

    const fareNum = Number(fare);
    if (!routeText.trim() || !fareNum || fareNum < 1000 || fareNum > 200000 || !accountNumber.trim()) {
      alert('이동 경로, 실제 결제 금액(1,000~200,000원), 본인 계좌번호를 모두 정확히 입력해 주세요.');
      return;
    }
    if (!venueFile || !receiptFile || !arrivalFile) {
      alert('먹튀 방지를 위해 현장 사진·결제 완료 영수증·도착 사진 3장을 먼저 첨부해 주세요.');
      return;
    }
    if (venueFile.size < 15000 || receiptFile.size < 15000 || arrivalFile.size < 15000) {
      setPhotoStatus('✗ 반려: 너무 흐리거나 해상도가 낮은 사진이 포함되어 있습니다.');
      alert('반려: 식별이 어려운 낮은 해상도의 사진은 등록할 수 없습니다.');
      return;
    }

    setIsLoading(true);
    setPhotoStatus('영수증 및 현장 증빙 판독 중...');
    try {
      const receiptOcr = await Tesseract.recognize(receiptFile, 'kor+eng');
      const rText = (receiptOcr.data.text || '').replace(/\s+/g, '');

      if (rText.includes('예상요금') || rText.includes('호출하기') || rText.includes('예상약')) {
        setPhotoStatus('✗ 반려: 예상 요금·호출 화면 대신 결제 완료 영수증을 올려 주세요.');
        alert('반려되었습니다: 예상 요금 화면 대신 실제 [결제 완료] 영수증을 올려 주세요.');
        setIsLoading(false);
        return;
      }

      const hasAmount = rText.includes('원') || rText.includes('합계') || rText.includes('금액');
      const hasApproval =
        rText.includes('승인') || rText.includes('결제') || rText.includes('시각') || rText.includes('거래');
      if (!hasAmount || !hasApproval) {
        setPhotoStatus('✗ 반려: 영수증에서 금액·결제 시각·승인번호를 확인할 수 없습니다.');
        alert('반려되었습니다: 금액, 결제 시각, 승인번호(또는 차량번호)가 보이는 영수증을 올려 주세요.');
        setIsLoading(false);
        return;
      }

      const venueOcr = await Tesseract.recognize(venueFile, 'kor+eng');
      const vText = (venueOcr.data.text || '').replace(/\s+/g, '');
      if (
        !vText.includes('총회') &&
        !vText.includes('성결') &&
        !vText.includes('학생') &&
        !vText.includes('2027')
      ) {
        setPhotoStatus('✗ 반려: 현장 사진에서 총회 현수막·성결대 안내판이 확인되지 않았습니다.');
        alert('반려되었습니다: 학생총회 장소(현수막·무대·안내판)가 보이게 촬영해 주세요.');
        setIsLoading(false);
        return;
      }

      // 동일 영수증 중복 청구 차단용 SHA-256 해시
      const receiptHash = await sha256Hex(`${rText.slice(0, 120)}:${fareNum}`);

      setPhotoStatus('증빙 사진 압축 및 업로드 중...');
      const [venueUrl, receiptUrl, arrivalUrl] = await Promise.all([
        uploadProofImage(venueFile, 'venue', user.id),
        uploadProofImage(receiptFile, 'receipt', user.id),
        uploadProofImage(arrivalFile, 'arrival', user.id),
      ]);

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
        venue_image_url: venueUrl,
        receipt_image_url: receiptUrl,
        arrival_image_url: arrivalUrl,
        receipt_hash: receiptHash,
        status: 'OPEN', // 증빙 검증 완료 후 후원 대기
      });

      if (error) {
        if (error.code === '23505') {
          throw new Error('이미 등록된 영수증입니다. 중복 신청은 불가능합니다.');
        }
        throw error;
      }

      alert('증빙 검증 및 후불 정산 요청이 등록되었습니다! 선배님 입금 후 [입금 확인 완료]를 눌러 주세요.');
      setRouteText('');
      setFare('');
      setAccountNumber('');
      setWriteMsg('');
      setVenueFile(null);
      setReceiptFile(null);
      setArrivalFile(null);
      setPhotoStatus('');
      fetchRequests(false);
      fetchHomeStats();
      setView('home');
    } catch (err: any) {
      setPhotoStatus(`✗ ${err.message || '등록 중 오류가 발생했습니다.'}`);
      alert(err.message || '등록 오류');
    } finally {
      setIsLoading(false);
    }
  }

  // 1-1) 1:1 후원 매칭 (서버 RPC)
  async function handleMatchRequest(item: any) {
    if (!requireVerified('1:1 후원 매칭')) return;
    if (isStudent && !isAdmin) {
      alert('후원 매칭은 졸업생(선배) 계정에서만 가능합니다.');
      return;
    }
    if (item.user_id === user.id) {
      alert('본인이 작성한 요청에는 매칭할 수 없습니다.');
      return;
    }
    if (item.status !== 'OPEN') {
      alert('이미 매칭되었거나 완료된 요청입니다.');
      return;
    }

    try {
      const { data, error } = await supabase.rpc('match_request', {
        p_request_id: String(item.id),
      });
      if (error) throw error;

      alert(
        `${data.author_name || item.author_name} 학우님과 1:1 매칭이 완료되었습니다!\n입금 계좌: ${data.bank_name} ${data.account_number}\n\n※ 매칭 후 5분간 [계좌 다시 보기]로 확인할 수 있습니다.`
      );
      fetchRequests(false);
    } catch (err: any) {
      alert('매칭 오류: ' + (err.message || '잠시 후 다시 시도해 주세요.'));
      fetchRequests(false);
    }
  }

  // 1-2) 매칭 후 5분 이내 계좌 다시 보기
  async function handleViewMatchedAccount(item: any) {
    if (!requireVerified('계좌 확인')) return;
    try {
      const { data, error } = await supabase.rpc('get_matched_account', {
        p_request_id: String(item.id),
      });
      if (error) throw error;

      const remainSec = Math.max(
        0,
        Math.ceil((new Date(data.expires_at).getTime() - Date.now()) / 1000)
      );
      const min = Math.floor(remainSec / 60);
      const sec = remainSec % 60;
      alert(
        `입금 계좌: ${data.bank_name} ${data.account_number}\n남은 공개 시간: ${min}분 ${sec}초`
      );
    } catch (err: any) {
      alert(err.message || '계좌 정보를 불러올 수 없습니다.');
    }
  }

  // 1-3) 후배가 실제 입금 확인 후 최종 완료 처리
  async function handleConfirmDeposit(item: any) {
    if (!requireVerified('입금 확인 처리')) return;
    if (!isAdmin && item.user_id !== user.id) {
      alert('본인 요청 건만 입금 확인 처리할 수 있습니다.');
      return;
    }
    if (!confirm('선배님의 입금을 실제로 확인하셨나요? 확인 후 완료 처리됩니다.')) return;

    const { data, error } = await supabase
      .from('requests')
      .update({ status: 'DONE' })
      .eq('id', item.id)
      .eq('status', 'MATCHED')
      .select('id');

    if (error || !data?.length) {
      alert('완료 처리에 실패했습니다. 잠시 후 다시 시도해 주세요.');
      return;
    }

    fetchRequests(false);
    fetchHomeStats();
    alert('입금 확인이 완료되었습니다! 응원 게시판에 감사 인사를 남겨 주세요.');
  }

  // 2) 응원 & 감사 인사 등록
  async function handleAddCheer() {
    if (!requireVerified('응원 및 감사 인사 작성')) return;
    if (!cheerInput.trim()) {
      alert('응원 메시지를 입력해 주세요.');
      return;
    }

    const author = formatDisplayName(profile || { name: user.email });
    try {
      const { error } = await supabase.from('cheers').insert({
        user_id: user.id,
        author_name: author,
        content: cheerInput.trim(),
      });
      if (error) throw error;
      setCheerInput('');
      fetchCheers(false);
      fetchHomeStats();
    } catch (err: any) {
      alert('응원 등록 오류: ' + (err.message || '잠시 후 다시 시도해 주세요.'));
    }
  }

  // 3) 카풀 등록 및 동시성 안전 매칭
  async function handleCreateCarpool() {
    if (!requireVerified('카풀 등록')) return;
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
      fetchCarpools(false);
      fetchHomeStats();
    } catch (err: any) {
      alert('카풀 등록 오류: ' + (err.message || '잠시 후 다시 시도해 주세요.'));
    } finally {
      setIsLoading(false);
    }
  }

  async function handleMatchCarpool(item: any) {
    if (!requireVerified('카풀 매칭')) return;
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
      const { data: updated, error } = await supabase
        .from('carpools')
        .update({ status: 'MATCHED', matched_by: displayMatcher })
        .eq('id', item.id)
        .eq('status', 'OPEN')
        .select('id, status, matched_by');
      if (error) throw error;

      if (!updated || updated.length === 0) {
        alert('이미 다른 분과 매칭되었거나 처리할 수 없는 글입니다.');
        fetchCarpools(false);
        return;
      }

      alert('카풀 매칭이 완료되었습니다! (무료 동승 원칙 준수)');
      fetchCarpools(false);
    } catch (err: any) {
      alert('매칭 오류: ' + (err.message || '잠시 후 다시 시도해 주세요.'));
    }
  }

  // 4) 선결제 인증 등록 (Storage CDN 업로드)
  async function handleCreatePrepay() {
    if (!requireVerified('선결제 인증 글 작성')) return;
    if (!isAlumni && !isAdmin) {
      alert('선결제 인증 글은 졸업생(선배) 계정에서 작성할 수 있습니다.');
      return;
    }
    if (!ppStore.trim() || !ppItem.trim()) {
      alert('가게 이름과 선결제 메뉴/수량을 입력해 주세요.');
      return;
    }
    if (!ppStoreFile || !ppReceiptFile) {
      alert('가게 사진과 결제 영수증 사진 2장을 모두 첨부해 주세요.');
      return;
    }

    setIsLoading(true);
    setPpOcrStatus('영수증 텍스트 변환 및 가게 이름 대조 중...');
    try {
      const ocrResult = await Tesseract.recognize(ppReceiptFile, 'kor+eng');
      const rText = (ocrResult.data.text || '').replace(/\s+/g, '').toUpperCase();
      const cleanStore = ppStore.trim().replace(/\s+/g, '').toUpperCase();

      const hasStoreName = rText.includes(cleanStore);
      const hasPaymentKeyword =
        rText.includes('원') ||
        rText.includes('합계') ||
        rText.includes('결제') ||
        rText.includes('승인') ||
        rText.includes('금액');

      if (!hasStoreName || !hasPaymentKeyword) {
        setPpOcrStatus(
          `✗ 반려: 영수증에서 입력하신 가게 이름(${hasStoreName ? 'O' : 'X'}) 또는 결제·금액 정보(${hasPaymentKeyword ? 'O' : 'X'})를 확인할 수 없습니다.`
        );
        alert('반려되었습니다: 입력하신 가게 이름과 결제 금액·승인 내역이 선명하게 보이는 영수증을 첨부해 주세요.');
        setIsLoading(false);
        return;
      }

      setPpOcrStatus('이미지 압축 및 저장소 업로드 중...');
      const [storeImageUrl, receiptImageUrl] = await Promise.all([
        uploadPrepayImage(ppStoreFile, 'store', user.id),
        uploadPrepayImage(ppReceiptFile, 'receipt', user.id),
      ]);

      const displayAuthor = formatDisplayName(profile || { name: user.email });
      const { error } = await supabase.from('prepays').insert({
        user_id: user.id,
        author_name: displayAuthor,
        store_name: ppStore.trim(),
        item_info: ppItem.trim(),
        amount: Number(ppAmount) || 0,
        keyword: ppKeyword.trim() || '현장 문의',
        message: ppMsg.trim(),
        store_image_url: storeImageUrl,
        receipt_image_url: receiptImageUrl,
        likes: 0,
        status: 'OPEN',
      });
      if (error) throw error;

      setPpOcrStatus('✓ 영수증 확인 및 선결제 인증 등록 완료!');
      alert('영수증 확인이 완료되어 선결제 인증 글이 등록되었습니다!');
      setPpStore('');
      setPpItem('');
      setPpAmount('');
      setPpKeyword('');
      setPpMsg('');
      setPpStoreFile(null);
      setPpReceiptFile(null);
      setShowPrepayForm(false);
      fetchPrepays(false);
      fetchHomeStats();
    } catch (err: any) {
      setPpOcrStatus('✗ 판독 또는 업로드 중 오류가 발생했습니다.');
      alert('선결제 등록 오류: ' + (err.message || '잠시 후 다시 시도해 주세요.'));
    } finally {
      setIsLoading(false);
    }
  }

  // 5) 선결제 하트 원자적 토글
  async function handleTogglePrepayLike(item: any) {
    const id = String(item.id);
    if (likingIdsRef.current.has(id)) return;

    likingIdsRef.current.add(id);
    const alreadyLiked = likedPrepayIds.includes(id);
    const delta = alreadyLiked ? -1 : 1;
    const prevLikes = Number(item.likes || 0);
    const optimisticLikes = Math.max(0, prevLikes + delta);
    const prevIds = likedPrepayIds;
    const nextIds = alreadyLiked
      ? likedPrepayIds.filter((x) => x !== id)
      : [...likedPrepayIds, id];

    setLikedPrepayIds(nextIds);
    setPrepays((prev) =>
      prev.map((p) => (String(p.id) === id ? { ...p, likes: optimisticLikes } : p))
    );

    try {
      const { data: updatedLikes, error } = await supabase.rpc('toggle_prepay_like', {
        p_prepay_id: id,
        p_delta: delta,
      });
      if (error) throw error;

      if (typeof updatedLikes === 'number') {
        setPrepays((prev) =>
          prev.map((p) => (String(p.id) === id ? { ...p, likes: updatedLikes } : p))
        );
      }
      try {
        localStorage.setItem('sku_prepay_likes', JSON.stringify(nextIds));
      } catch {
        // ignore
      }
    } catch (err: any) {
      setLikedPrepayIds(prevIds);
      setPrepays((prev) =>
        prev.map((p) => (String(p.id) === id ? { ...p, likes: prevLikes } : p))
      );
      alert('하트 처리 오류: ' + (err.message || '잠시 후 다시 시도해 주세요.'));
    } finally {
      likingIdsRef.current.delete(id);
    }
  }

  const filteredRequests = requests.filter(() => reqFilter === 'ALL' || reqFilter === '교통');
  const displayRequestTotal = reqFilter === '기타' ? 0 : homeStats.request_count;

  const filteredCarpools = carpools.filter((c) =>
    carpoolTab === 'ALL' ? true : c.carpool_type === carpoolTab
  );

  const totalDelivered = homeStats.total_delivered;
  const doneCount = homeStats.done_count;

  return (
    <div className="min-h-screen w-full bg-[#f4f7fc] text-slate-900 relative pb-24 md:pb-12">
      <header className="sticky top-0 z-30 w-full bg-[#1B4EA3] text-white px-4 md:px-8 lg:px-12 py-3 flex items-center justify-between gap-4 shadow-sm">
        <button onClick={() => setView('home')} className="flex items-center gap-2 text-left shrink-0">
          <img
            src="/sku-logo.png"
            alt="성결대학교 로고"
            className="w-8 h-8 rounded-full bg-white object-contain p-0.5"
          />
          <div className="flex items-center gap-1.5">
            <span className="font-extrabold text-[15px] md:text-[17px] tracking-tight">성결대학교</span>
            <span className="text-white/60 text-xs">|</span>
            <span className="text-[12px] md:text-[13px] font-medium text-white/95">학생총회 지원</span>
          </div>
        </button>

        <nav className="hidden md:flex items-center gap-1.5 lg:absolute lg:left-1/2 lg:-translate-x-1/2">
          {[
            { id: 'home', label: '후원 목록' },
            { id: 'carpool', label: '태워 주기' },
            { id: 'prepay', label: '선결제' },
            { id: 'account', label: '내 활동' },
          ].map((tab) => {
            const isActive =
              tab.id === 'account'
                ? view === 'account' || view === 'login'
                : tab.id === 'prepay'
                ? view === 'prepay' || view === 'prepay_guide'
                : view === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  if (tab.id === 'carpool') {
                    setCpFormType(null);
                    setView('carpool');
                  } else if (tab.id === 'account') {
                    setView(user ? 'account' : 'login');
                  } else {
                    setView(tab.id as PageView);
                  }
                }}
                className={`px-4 py-1.5 rounded-full text-xs lg:text-[13px] font-bold transition ${
                  isActive
                    ? 'bg-white text-[#1B4EA3] shadow-sm'
                    : 'text-white/90 hover:bg-white/15'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        <button
          onClick={() => setView(user ? 'account' : 'login')}
          className="text-xs font-bold border border-white/70 bg-white/10 hover:bg-white/20 text-white px-3.5 py-1.5 rounded-full transition shrink-0"
        >
          {user ? (isAdmin ? '관리자' : '내 계정') : '로그인'}
        </button>
      </header>

      {/* ===== 1. 홈(메인) 페이지 ===== */}
      {view === 'home' && (
        <>
          <section className="relative w-full bg-gradient-to-b from-[#17428F] to-[#1D54B5] text-white px-5 md:px-8 lg:px-12 pt-7 md:pt-10 pb-9 md:pb-12 overflow-hidden">
            <img
              src="/sku-logo.png"
              alt=""
              className="pointer-events-none select-none absolute -right-10 -top-6 w-64 h-64 md:w-96 md:h-96 opacity-10 object-contain"
            />
            <div className="relative z-10 grid grid-cols-1 md:grid-cols-12 md:items-center gap-6">
              <div className="md:col-span-7">
                <h1 className="text-[42px] md:text-[56px] font-gungsuh yeongam-shimmer leading-tight">
                  靈岩聖潔
                </h1>
                <p className="mt-1 text-[15px] md:text-[18px] font-semibold text-white/95">
                  성결대학교 학생총회 교통비 지원 플랫폼
                </p>
              </div>

              {/* 목표금액(500만 원) 제거 → 누적 전달 모금액만 표시 */}
              <div className="md:col-span-5 rounded-2xl bg-white/15 backdrop-blur-sm border border-white/20 p-4 md:p-5">
                <p className="text-xs md:text-[13px] text-white/85">
                  지금까지 <strong className="text-white">{doneCount}건</strong>이 전달됐습니다.
                </p>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="text-[34px] md:text-[40px] font-black tracking-tight text-white">
                    {totalDelivered.toLocaleString()}
                  </span>
                  <span className="text-sm font-bold text-white/90">원</span>
                </div>
                <p className="mt-2 text-[11px] font-semibold text-white/75">
                  누적 전달 모금액 (실제 결제 영수증 검증 완료 기준)
                </p>
              </div>
            </div>
          </section>

          <main className="w-full px-4 md:px-8 lg:px-12 -mt-4 md:-mt-6 relative z-20 space-y-4 pb-8">
            {user && !isVerified && (
              <section className="bg-amber-50 border border-amber-300 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
                <p className="text-[11.5px] md:text-xs font-bold text-amber-950 leading-snug">
                  아직 본인 인증이 완료되지 않았습니다. 인증 후 모든 기능을 이용할 수 있습니다.
                </p>
                <div className="flex items-center gap-2">
                  <Link
                    href="/verify"
                    className="shrink-0 px-3.5 py-1.5 rounded-lg bg-[#1B56B8] text-white text-[11px] font-extrabold"
                  >
                    웹메일 인증
                  </Link>
                  <button
                    onClick={() => {
                      const email = (user.email || '').toLowerCase();
                      setView(email.endsWith('@sungkyul.ac.kr') ? 'verify_student' : 'verify_alumni');
                    }}
                    className="shrink-0 px-3.5 py-1.5 rounded-lg bg-amber-600 text-white text-[11px] font-extrabold"
                  >
                    인증하기
                  </button>
                </div>
              </section>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-stretch">
              <section className="lg:col-span-7 lg:col-start-1 lg:row-start-1 lg:row-span-2 bg-white rounded-2xl p-4 md:p-5 border border-slate-200 shadow-sm flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="bg-amber-100 text-amber-800 text-[10px] font-extrabold px-2 py-0.5 rounded">
                      {!user || !isVerified ? '로그인' : isAlumni ? '선배님 안내' : '후불 정산 안내'}
                    </span>
                    <h2 className="text-[14px] md:text-[15px] font-extrabold text-[#103575]">
                      {!user || !isVerified
                        ? '로그인 및 인증 방법'
                        : isAlumni
                        ? '졸업생(선배) 이용 안내'
                        : '영암성결 학생총회 안내 (후불 지원)'}
                    </h2>
                  </div>
                  <button
                    onClick={() => setView(!user || !isVerified || isAlumni ? 'guide' : 'photo_guide')}
                    className="text-[11px] md:text-xs font-bold text-[#1B56B8] underline underline-offset-2 shrink-0"
                  >
                    {!user || !isVerified ? '로그인 방법 안내' : isAlumni ? '상세 보기' : '사진·영수증 안내'}
                  </button>
                </div>

                {(!user || !isVerified) && (
                  <div className="flex-1 flex flex-col justify-center gap-2.5 text-[11.5px] md:text-xs text-slate-700">
                    <div className="bg-blue-50/70 rounded-xl p-3 space-y-1">
                      <p className="font-extrabold text-[#103575]">재학생 인증 순서</p>
                      <p>① 교내 웹메일 OTP 인증 (신입생·휴학생은 마스킹 모바일 학생증 수동 인증)</p>
                      <p>② 학교 Google 계정(<strong>@sungkyul.ac.kr</strong>) 로그인 후 요청 작성</p>
                      <Link
                        href="/verify"
                        className="inline-block mt-1 font-bold text-[#1B56B8] underline underline-offset-2"
                      >
                        교내 웹메일 OTP · 학생증 인증 페이지 열기 →
                      </Link>
                    </div>
                    <div className="bg-red-50/70 rounded-xl p-3 space-y-1">
                      <p className="font-extrabold text-[#991B1B]">졸업생(선배) 로그인 순서</p>
                      <p>① 일반 Google 계정 로그인 → ② <strong>졸업증명서</strong> 인증 완료</p>
                    </div>
                  </div>
                )}

                {user && isVerified && isAlumni && (
                  <div className="flex-1 bg-slate-50 rounded-xl p-3.5 flex flex-col justify-center gap-2 text-[11.5px] md:text-xs text-slate-700">
                    <p>
                      <strong className="text-[#D92027] inline-block w-[78px]">카풀 매칭법</strong>
                      [태워 주기] 탭에서 동승 희망 글을 매칭하거나 직접 등록 (무료 동승 원칙)
                    </p>
                    <p>
                      <strong className="text-[#D92027] inline-block w-[78px]">후불 지원법</strong>
                      영수증·현장 인증이 끝난 요청만 노출됩니다. 사진 확인 후 [1:1 매칭하기] → 5분 내 직접 송금
                    </p>
                    <p>
                      <strong className="text-[#D92027] inline-block w-[78px]">선결제 안내</strong>
                      [선결제] 탭에서 가게 이름·가게 사진·결제 영수증을 인증해 공유
                    </p>
                  </div>
                )}

                {user && isVerified && !isAlumni && (
                  <div className="flex-1 flex flex-col justify-center gap-2.5">
                    <p className="text-xs text-slate-600 leading-relaxed">
                      먹튀 방지와 선배님 신뢰 확보를 위해 <strong>증빙 3장 선 업로드 → 후불 지원</strong> 방식으로 운영합니다.
                    </p>
                    <div className="bg-slate-50 rounded-xl p-3 space-y-1.5 text-[11.5px] md:text-xs text-slate-700">
                      <p>
                        <strong className="text-[#1B56B8] inline-block w-20">1. 이동·증빙</strong>
                        현장 사진·결제 영수증·도착 사진 3장 첨부 후 정산 요청 등록
                      </p>
                      <p>
                        <strong className="text-[#1B56B8] inline-block w-20">2. 매칭·송금</strong>
                        선배님이 증빙 확인 후 1:1 매칭 및 본인 계좌로 직접 송금
                      </p>
                      <p>
                        <strong className="text-[#1B56B8] inline-block w-20">3. 입금 확인</strong>
                        입금 확인 후 [입금 확인 완료] 클릭 및 감사 인사 남기기
                      </p>
                    </div>
                  </div>
                )}
              </section>

              <section className="lg:col-span-5 lg:col-start-8 lg:row-start-1 bg-white rounded-2xl p-4 md:p-5 border border-slate-200 shadow-sm flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-slate-500">
                    함께하는 <span className="font-gungsuh text-[#103575] text-[14px] tracking-[0.08em]">聖潔人</span>
                  </p>
                  <p className="text-[28px] font-black text-[#103575] leading-tight mt-0.5">
                    {homeStats.request_count + homeStats.carpool_count + homeStats.prepay_count}
                    <span className="text-sm font-bold text-slate-700 ml-0.5">명</span>
                  </p>
                </div>
                <div className="text-right text-[11.5px] md:text-xs text-slate-600 space-y-1">
                  <p>
                    재학생 <strong className="text-[#1B56B8]">{homeStats.request_count}명</strong> · 선배{' '}
                    <strong className="text-[#D92027]">{homeStats.done_count + homeStats.prepay_count}명</strong>
                  </p>
                  <p>
                    카풀 참여 예정 <strong className="text-slate-900">{homeStats.carpool_count}명</strong>
                  </p>
                </div>
              </section>

              <section className="lg:col-span-4 lg:col-start-9 lg:row-start-4 bg-white rounded-2xl p-4 md:p-5 border border-slate-200 shadow-sm flex flex-col gap-3 h-full">
                <div className="flex items-center justify-between">
                  <h2 className="text-[14px] md:text-[15px] font-extrabold text-slate-900">
                    응원 & 감사 인사 <span className="text-[#1B56B8]">{homeStats.cheer_count}개</span>
                  </h2>
                  <span className="text-[10px] font-bold bg-blue-50 text-[#1B56B8] px-2 py-0.5 rounded-full">
                    전체 공개
                  </span>
                </div>
                <div className="flex gap-2">
                  <input
                    value={cheerInput}
                    onChange={(e) => setCheerInput(e.target.value)}
                    onFocus={(e) => {
                      if (!user || !isVerified) {
                        e.currentTarget.blur();
                        requireVerified('응원 및 감사 인사 작성');
                      }
                    }}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleAddCheer(); }}
                    placeholder={
                      user && isVerified
                        ? '선후배님께 따뜻한 한마디를 남겨주세요'
                        : '로그인·본인 인증 후 메시지를 남길 수 있습니다'
                    }
                    className="flex-1 min-w-0 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 bg-white placeholder:text-slate-400"
                  />
                  <button
                    onClick={handleAddCheer}
                    className="px-4 py-2 rounded-xl bg-[#1B56B8] text-white text-xs font-bold shrink-0"
                  >
                    등록
                  </button>
                </div>
                {cheers.length === 0 ? (
                  <p className="flex-1 flex items-center justify-center text-center text-[11.5px] text-slate-400 py-5">
                    아직 등록된 응원 및 감사 인사가 없습니다.
                  </p>
                ) : (
                  <div className="flex-1 space-y-2.5 pt-1 max-h-72 overflow-y-auto">
                    {cheers.map((c) => (
                      <div key={c.id} className="text-xs leading-relaxed border-b border-slate-100 last:border-b-0 pb-2 last:pb-0">
                        <p className="font-bold text-[#1B56B8]">
                          {c.author_name}{' '}
                          <span className="text-slate-400 font-normal">· {formatRelativeTime(c.created_at)}</span>
                        </p>
                        <p className="text-slate-700 mt-0.5">{c.content}</p>
                      </div>
                    ))}
                    {hasMoreCheers && (
                      <button
                        onClick={() => fetchCheers(true)}
                        className="w-full py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-600 transition"
                      >
                        응원 메시지 더 보기
                      </button>
                    )}
                  </div>
                )}
              </section>

              <section className="lg:col-span-12 lg:col-start-1 lg:row-start-3 bg-red-50/70 rounded-2xl p-4 md:p-5 border border-red-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="bg-[#D92027] text-white text-[10px] font-extrabold px-1.5 py-0.5 rounded">
                      중요
                    </span>
                    <h3 className="text-xs md:text-[13px] font-extrabold text-[#991B1B]">후원 전 인증 자료 반드시 확인</h3>
                  </div>
                  <button
                    onClick={() => setView('photo_guide')}
                    className="text-[11px] font-bold text-[#D92027] underline underline-offset-2"
                  >
                    예시 보기
                  </button>
                </div>
                <ul className="text-[11.5px] md:text-xs text-red-900/90 space-y-1 lg:space-y-0 lg:grid lg:grid-cols-3 lg:gap-4 list-disc list-inside">
                  <li><strong>후불 정산 원칙:</strong> 현장·영수증·도착 3장 선 검증이 끝난 요청만 올라옵니다.</li>
                  <li><strong>영수증 확인:</strong> 첨부 사진을 클릭해 실제 결제 금액과 요청 금액이 일치하는지 확인하세요.</li>
                  <li><strong>후원 연결:</strong> &apos;매칭하기&apos; 후 5분간 계좌가 공개되며, 입금 확인 후 완료 처리됩니다.</li>
                </ul>
              </section>

              <section className="lg:col-span-5 lg:col-start-8 lg:row-start-2 bg-white rounded-2xl p-4 md:p-5 border border-slate-200 shadow-sm flex flex-col justify-between gap-3">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">자동 매칭</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    증빙 검증이 완료된 요청 건을 선배님과 1:1로 연결해 드립니다.
                  </p>
                </div>
                {isStudent ? (
                  <div className="w-full py-3 rounded-xl bg-slate-100 text-slate-500 text-xs font-bold text-center">
                    후원 매칭은 졸업생(선배) 계정에서만 가능합니다.
                  </div>
                ) : (
                  <button
                    onClick={() => {
                      if (!requireVerified('후원 매칭')) return;
                      alert('후원 요청 목록에서 증빙 사진을 확인한 뒤 1:1 매칭하기 버튼을 눌러주세요.');
                    }}
                    className="w-full py-3 rounded-xl bg-[#1B56B8] hover:bg-[#103575] text-white text-sm font-extrabold transition"
                  >
                    매칭 방법 안내
                  </button>
                )}
              </section>

              <section className="lg:col-span-8 lg:col-start-1 lg:row-start-4 flex flex-col gap-3.5 h-full lg:bg-white lg:p-5 lg:rounded-2xl lg:border lg:border-slate-200 lg:shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base md:text-lg font-extrabold text-slate-900">
                    후원 요청 <span className="text-[#D92027]">{displayRequestTotal}건</span>
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        fetchRequests(false);
                        fetchHomeStats();
                      }}
                      className="text-xs font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 px-3 py-2 rounded-lg transition"
                    >
                      새로고침
                    </button>
                    {!isAlumni && (
                      <button
                        onClick={() => {
                          if (!requireVerified('후불 교통비 정산 요청')) return;
                          setPhotoStatus('');
                          setView('write');
                        }}
                        className="text-xs font-bold text-[#1B56B8] bg-white border border-blue-200 hover:bg-blue-50 px-3.5 py-2 rounded-lg transition"
                      >
                        + 정산 요청 쓰기
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(['ALL', '교통', '기타'] as const).map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setReqFilter(tab)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition ${
                        reqFilter === tab
                          ? 'bg-[#1B56B8] text-white border-[#1B56B8]'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {tab === 'ALL'
                        ? `전체 ${homeStats.request_count}`
                        : tab === '교통'
                        ? `교통 ${homeStats.request_count}`
                        : `${tab} 0`}
                    </button>
                  ))}
                </div>

                {filteredRequests.length === 0 ? (
                  <div className="flex-1 flex items-center justify-center bg-white lg:bg-slate-50 rounded-2xl p-10 text-center text-xs md:text-sm text-slate-500 border border-slate-200">
                    등록된 후원 요청이 없습니다.
                  </div>
                ) : (
                  <div className="space-y-3.5">
                    <div className={`grid gap-3.5 ${filteredRequests.length === 1 ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'}`}>
                      {filteredRequests.map((r) => {
                        const isMatchedByMe = Boolean(user && r.matched_by_id === user.id);
                        const hasProofImages = Boolean(
                          r.venue_image_url || r.receipt_image_url || r.arrival_image_url
                        );
                        return (
                          <div key={r.id} className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-2.5 flex flex-col justify-between">
                            <div className="space-y-2">
                              <div className="flex items-start justify-between">
                                <div>
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <p className="text-xs font-extrabold text-slate-900">
                                      {r.author_name || '성결대 재학생'}
                                    </p>
                                    {hasProofImages && (
                                      <span className="text-[9.5px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-1.5 py-0.5 rounded-full">
                                        증빙 검증됨
                                      </span>
                                    )}
                                  </div>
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

                              {hasProofImages && (
                                <div className="grid grid-cols-3 gap-1.5 pt-1">
                                  {[
                                    { url: r.venue_image_url, label: '현장' },
                                    { url: r.receipt_image_url, label: '영수증' },
                                    { url: r.arrival_image_url, label: '도착' },
                                  ].map(
                                    (img) =>
                                      img.url && (
                                        <a
                                          key={img.label}
                                          href={img.url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="block space-y-0.5 group"
                                        >
                                          <img
                                            src={img.url}
                                            alt={`${img.label} 인증 사진`}
                                            loading="lazy"
                                            decoding="async"
                                            className="w-full h-16 object-cover rounded-lg border border-slate-200 group-hover:opacity-90 transition"
                                          />
                                          <p className="text-[9.5px] text-center font-semibold text-slate-500">
                                            {img.label}
                                          </p>
                                        </a>
                                      )
                                  )}
                                </div>
                              )}
                            </div>

                            <div className="pt-2.5 mt-1 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] text-slate-400">
                                {r.status === 'DONE'
                                  ? '입금 확인 완료'
                                  : r.status === 'MATCHED'
                                  ? `송금 대기${r.matched_by ? ` (${r.matched_by})` : ''}`
                                  : '계좌는 매칭 시 5분간 공개'}
                              </span>

                              {r.status === 'DONE' ? (
                                <span className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-bold shrink-0">
                                  정산 완료
                                </span>
                              ) : r.status === 'MATCHED' ? (
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {user && (isMatchedByMe || isAdmin) && (
                                    <button
                                      onClick={() => handleViewMatchedAccount(r)}
                                      className="px-3 py-2 rounded-xl bg-blue-50 border border-blue-200 text-[#1B56B8] text-xs font-bold shrink-0"
                                    >
                                      계좌 다시 보기
                                    </button>
                                  )}
                                  {user && (r.user_id === user.id || isAdmin) ? (
                                    <button
                                      onClick={() => handleConfirmDeposit(r)}
                                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shrink-0"
                                    >
                                      입금 확인 완료
                                    </button>
                                  ) : !isMatchedByMe ? (
                                    <span className="px-3.5 py-2 rounded-xl bg-blue-50 text-[#1B56B8] text-xs font-bold shrink-0">
                                      매칭 완료
                                    </span>
                                  ) : null}
                                </div>
                              ) : user && r.user_id === user.id ? (
                                <span className="px-3.5 py-2 rounded-xl bg-slate-100 text-slate-500 text-xs font-bold shrink-0">
                                  선배님 매칭 대기 중
                                </span>
                              ) : isStudent ? (
                                <span className="px-3.5 py-2 rounded-xl bg-slate-100 text-slate-400 text-xs font-bold shrink-0">
                                  선배 전용 매칭
                                </span>
                              ) : (
                                <button
                                  onClick={() => handleMatchRequest(r)}
                                  className="px-4 py-2 rounded-xl bg-[#1B56B8] text-white text-xs font-bold shrink-0"
                                >
                                  1:1 매칭하기
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {hasMoreRequests && reqFilter !== '기타' && (
                      <button
                        onClick={() => fetchRequests(true)}
                        className="w-full py-2.5 rounded-xl bg-white lg:bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 transition"
                      >
                        후원 요청 더 보기 ({requests.length} / {homeStats.request_count})
                      </button>
                    )}
                  </div>
                )}
              </section>
            </div>

            <footer className="pt-6 pb-3 text-center space-y-2 border-t border-slate-200/80">
              <div className="flex items-center justify-center gap-3 text-[11px] md:text-xs text-slate-500">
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
              <p className="text-[11px] md:text-xs font-bold text-slate-600">
                본 플랫폼은 성결대학교 재학생이 자발적으로 운영합니다.
              </p>
              <p className="text-[10px] md:text-[11px] text-slate-400">
                성결대학교 공식 사이트가 아닙니다.
              </p>
            </footer>
          </main>
        </>
      )}

      {/* ===== 2. 후불 교통비 정산 요청 작성 (증빙 3종 선 업로드) ===== */}
      {view === 'write' && (
        <main className="w-full px-4 md:px-8 lg:px-12 py-5 md:py-8 space-y-4">
          <div className="flex items-center justify-between border-b pb-3">
            <h2 className="text-lg md:text-xl font-extrabold text-[#103575]">후불 교통비 정산 요청</h2>
            <button onClick={() => setView('home')} className="text-xs font-bold text-slate-500">← 돌아가기</button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 items-start">
            <div className="bg-white border border-slate-200 rounded-2xl p-4 md:p-6 space-y-4 shadow-sm">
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
              <div className="bg-red-50/80 border border-red-200 rounded-xl p-3 text-[11.5px] text-[#991B1B] leading-relaxed">
                <strong>먹튀 방지 후불 정산 원칙:</strong> 실제 이동·결제 후 <strong>현장 사진·결제 영수증·도착 사진 3장</strong>을 먼저 첨부해 검증을 통과해야 등록됩니다. 업로드 전 카드번호·전화번호·타인 얼굴은 반드시 가려 주세요.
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
                placeholder="실제 결제 금액 (1,000 ~ 200,000원)"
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
                rows={3}
                placeholder="선배님께 전할 한마디를 작성해 주세요."
                className="w-full border border-slate-300 rounded-xl px-3.5 py-3 text-sm text-slate-900 bg-white placeholder:text-slate-400"
              />
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 md:p-6 space-y-4 shadow-sm text-xs">
              <p className="font-extrabold text-[#103575] text-sm">증빙 사진 선 첨부 (필수 3장 · OCR 검증)</p>
              <label className="block space-y-1">
                <span className="font-bold text-slate-700">01. 총회 현장 인증샷 (현수막·무대·성결대 안내판 포함)</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setVenueFile(e.target.files?.[0] || null)}
                  className="w-full text-[11px] bg-white border border-slate-300 rounded-xl p-2"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-bold text-slate-700">02. 결제 완료 영수증 (금액·결제시각·승인번호 필수, 카드번호 가림)</span>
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
              <p className="text-[11px] text-slate-500 leading-relaxed">
                ※ 동일한 영수증은 중복 해시 검사로 재등록이 자동 차단됩니다. 업로드된 증빙 사진은 매칭 전 선배님이 확인할 수 있도록 카드에 공개됩니다.
              </p>
              {photoStatus && (
                <p className={`font-bold text-[11.5px] ${photoStatus.startsWith('✓') ? 'text-emerald-700' : 'text-[#D92027]'}`}>
                  {photoStatus}
                </p>
              )}
              <button
                disabled={isLoading}
                onClick={handleCreateRequest}
                className="w-full py-3.5 rounded-xl bg-[#D92027] hover:bg-[#b91c1c] disabled:bg-slate-400 text-white text-sm font-extrabold"
              >
                {isLoading ? '증빙 판독 및 업로드 중...' : '증빙 검증 후 정산 요청 등록하기'}
              </button>
            </div>
          </div>
        </main>
      )}

      {/* ===== 3. 무료 카풀(태워 주기) ===== */}
      {view === 'carpool' && (
        <main className="w-full px-4 md:px-8 lg:px-12 py-5 md:py-8 space-y-4">
          <div className="border-b pb-3 flex flex-col md:flex-row md:items-end md:justify-between gap-2">
            <div>
              <h2 className="text-lg md:text-xl font-extrabold text-[#103575]">무료 카풀 (태워 주기)</h2>
              <p className="text-xs md:text-sm text-slate-500 mt-1">
                재학생은 동승 희망 구간을, 졸업생은 태워 줄 구간을 등록하고 서로 매칭할 수 있습니다.
              </p>
            </div>

            <div className={`grid gap-2 md:w-auto ${isAdmin || !user ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {(!user || isStudent || isAdmin) && (
                <button
                  onClick={() => {
                    if (!requireVerified('동승 희망 등록')) return;
                    setCpFormType(cpFormType === 'NEED_RIDE' ? null : 'NEED_RIDE');
                  }}
                  className={`py-2.5 px-4 rounded-xl text-xs font-extrabold border transition ${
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
                    if (!requireVerified('태워 주기 등록')) return;
                    setCpFormType(cpFormType === 'OFFER_RIDE' ? null : 'OFFER_RIDE');
                  }}
                  className={`py-2.5 px-4 rounded-xl text-xs font-extrabold border transition ${
                    cpFormType === 'OFFER_RIDE'
                      ? 'bg-[#D92027] text-white border-[#D92027]'
                      : 'bg-red-50 text-[#D92027] border-red-200'
                  }`}
                >
                  + 태워 주기 (졸업생)
                </button>
              )}
            </div>
          </div>

          {cpFormType && (
            <div className="bg-white border border-slate-200 rounded-2xl p-4 md:p-5 space-y-3 shadow-sm">
              <div className="flex justify-between items-center">
                <p className="text-xs md:text-sm font-extrabold text-[#103575]">
                  {cpFormType === 'OFFER_RIDE' ? '졸업생 태워 주기 등록' : '재학생 동승 희망 등록'}
                </p>
                <button onClick={() => setCpFormType(null)} className="text-xs text-slate-400">닫기</button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                <input
                  value={cpDepart}
                  onChange={(e) => setCpDepart(e.target.value)}
                  placeholder="출발지 (예: 강남역)"
                  className="border border-slate-300 rounded-xl px-3 py-2.5 text-xs text-slate-900 bg-white placeholder:text-slate-400"
                />
                <input
                  value={cpDest}
                  onChange={(e) => setCpDest(e.target.value)}
                  placeholder="도착지 (예: 성결대)"
                  className="border border-slate-300 rounded-xl px-3 py-2.5 text-xs text-slate-900 bg-white placeholder:text-slate-400"
                />
                <input
                  value={cpTime}
                  onChange={(e) => setCpTime(e.target.value)}
                  placeholder="희망 시간 (예: 오후 5시 30분 출발)"
                  className="border border-slate-300 rounded-xl px-3 py-2.5 text-xs text-slate-900 bg-white placeholder:text-slate-400"
                />
                <input
                  value={cpMsg}
                  onChange={(e) => setCpMsg(e.target.value)}
                  placeholder="한마디 (예: 최대 2명 탑승 가능)"
                  className="border border-slate-300 rounded-xl px-3 py-2.5 text-xs text-slate-900 bg-white placeholder:text-slate-400"
                />
              </div>
              <button
                disabled={isLoading}
                onClick={handleCreateCarpool}
                className="w-full md:w-auto md:px-10 py-2.5 rounded-xl bg-[#103575] text-white text-xs font-extrabold"
              >
                {isLoading ? '등록 중...' : '등록하기'}
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="grid grid-cols-3 md:inline-grid gap-1.5 bg-slate-200/70 p-1 rounded-xl md:w-80 w-full">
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
            <button
              onClick={() => {
                fetchCarpools(false);
                fetchHomeStats();
              }}
              className="text-xs font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 px-3 py-2 rounded-lg transition"
            >
              새로고침
            </button>
          </div>

          {filteredCarpools.length === 0 ? (
            <div className="py-16 text-center text-xs md:text-sm text-slate-500 bg-white rounded-2xl border border-slate-200">
              등록된 카풀 글이 없습니다.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                {filteredCarpools.map((c) => (
                  <div key={c.id} className="border border-slate-200 rounded-2xl p-4 bg-white shadow-sm space-y-2 flex flex-col justify-between">
                    <div className="space-y-1.5">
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
                    </div>
                    <div className="pt-2 border-t border-slate-100 flex justify-between items-center">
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

              {hasMoreCarpools && (
                <button
                  onClick={() => fetchCarpools(true)}
                  className="w-full py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 transition"
                >
                  카풀 글 더 보기 ({carpools.length} / {homeStats.carpool_count})
                </button>
              )}
            </div>
          )}
        </main>
      )}

      {/* ===== 4. 선결제 인증 커뮤니티 ===== */}
      {view === 'prepay' && (
        <main className="w-full px-4 md:px-8 lg:px-12 py-5 md:py-8 space-y-4">
          <div className="border-b pb-3 flex flex-col md:flex-row md:items-end md:justify-between gap-3">
            <div>
              <h2 className="text-lg md:text-xl font-extrabold text-[#103575]">선결제 인증 커뮤니티</h2>
              <p className="text-xs md:text-sm text-slate-500 mt-1">
                선배님이 영수증 인증으로 남긴 선결제 소식을 확인하고 하트(♥)로 마음을 전하세요.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 w-full md:w-auto">
              <button
                onClick={() => setView('prepay_guide')}
                className="w-full sm:w-auto md:px-4 py-3 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-[#103575] text-xs font-extrabold transition shrink-0"
              >
                영수증 인증 안내
              </button>
              {(!user || isAlumni || isAdmin) && (
                <button
                  onClick={() => {
                    if (!requireVerified('선결제 인증 글 작성')) return;
                    setPpOcrStatus('');
                    setShowPrepayForm(!showPrepayForm);
                  }}
                  className="w-full sm:w-auto md:px-5 py-3 rounded-xl bg-[#D92027] hover:bg-[#b91c1c] text-white text-xs font-extrabold transition shrink-0"
                >
                  {showPrepayForm ? '작성 창 닫기' : '+ 선결제 영수증 인증 글 작성 (졸업생)'}
                </button>
              )}
            </div>
          </div>

          {showPrepayForm && (
            <div className="bg-white border border-slate-200 rounded-2xl p-4 md:p-6 space-y-3 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs md:text-sm font-extrabold text-[#103575]">선결제 영수증 인증</p>
                <button
                  onClick={() => setView('prepay_guide')}
                  className="text-[11px] font-bold text-[#1B56B8] underline underline-offset-2 shrink-0"
                >
                  인증 · 가리기 안내 보기
                </button>
              </div>
              <p className="text-[11px] md:text-xs text-slate-500">
                입력하신 <strong>가게 이름</strong>이 첨부한 <strong>영수증 텍스트</strong>에 포함되어 있어야 등록됩니다.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-2.5">
                  <input
                    value={ppStore}
                    onChange={(e) => setPpStore(e.target.value)}
                    placeholder="가게 이름 (영수증 상호명과 동일하게 입력)"
                    className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-xs text-slate-900 bg-white placeholder:text-slate-400"
                  />
                  <input
                    value={ppItem}
                    onChange={(e) => setPpItem(e.target.value)}
                    placeholder="선결제 메뉴/수량 (예: 아메리카노 30잔)"
                    className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-xs text-slate-900 bg-white placeholder:text-slate-400"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      value={ppAmount}
                      onChange={(e) => setPpAmount(e.target.value)}
                      placeholder="금액 (선택, 숫자만)"
                      className="border border-slate-300 rounded-xl px-3 py-2.5 text-xs text-slate-900 bg-white placeholder:text-slate-400"
                    />
                    <input
                      value={ppKeyword}
                      onChange={(e) => setPpKeyword(e.target.value)}
                      placeholder="이용 키워드 (예: 영암성결)"
                      className="border border-slate-300 rounded-xl px-3 py-2.5 text-xs text-slate-900 bg-white placeholder:text-slate-400"
                    />
                  </div>
                  <textarea
                    value={ppMsg}
                    onChange={(e) => setPpMsg(e.target.value)}
                    rows={3}
                    placeholder="후배들에게 전할 한마디를 남겨주세요."
                    className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-xs text-slate-900 bg-white placeholder:text-slate-400"
                  />
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3 text-[11.5px] flex flex-col justify-between">
                  <div className="space-y-3">
                    <label className="block space-y-1">
                      <span className="font-bold text-slate-700">01. 가게 사진 첨부 (필수)</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => setPpStoreFile(e.target.files?.[0] || null)}
                        className="w-full text-[11px] bg-white border border-slate-300 rounded-lg p-2"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="font-bold text-slate-700">02. 결제 영수증 사진 첨부 (OCR 자동 검증)</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => setPpReceiptFile(e.target.files?.[0] || null)}
                        className="w-full text-[11px] bg-white border border-slate-300 rounded-lg p-2"
                      />
                    </label>
                    {ppOcrStatus && (
                      <p className={`font-bold ${ppOcrStatus.startsWith('✓') ? 'text-emerald-700' : 'text-[#D92027]'}`}>
                        {ppOcrStatus}
                      </p>
                    )}
                  </div>
                  <button
                    disabled={isLoading}
                    onClick={handleCreatePrepay}
                    className="w-full py-3 rounded-xl bg-[#103575] text-white text-xs font-extrabold"
                  >
                    {isLoading ? '영수증 확인 및 등록 중...' : '영수증 인증 후 등록하기'}
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <button
              onClick={() => {
                fetchPrepays(false);
                fetchHomeStats();
              }}
              className="text-xs font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 px-3 py-1.5 rounded-lg transition"
            >
              새로고침
            </button>
          </div>

          {prepays.length === 0 ? (
            <div className="py-16 text-center text-xs md:text-sm text-slate-500 bg-white rounded-2xl border border-slate-200">
              아직 등록된 선결제 인증 글이 없습니다.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {prepays.map((p) => {
                  const isLiked = likedPrepayIds.includes(String(p.id));
                  return (
                    <article
                      key={p.id}
                      className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col justify-between"
                    >
                      <div>
                        <div className="p-4 pb-2.5 flex items-start justify-between">
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full">
                                ✓ 영수증 인증됨
                              </span>
                              <span className="text-[11px] font-bold text-[#1B56B8]">{p.author_name}</span>
                            </div>
                            <h3 className="text-[15px] font-black text-slate-900 mt-1">{p.store_name}</h3>
                          </div>
                          {Number(p.amount) > 0 && (
                            <span className="text-xs font-black text-[#D92027] shrink-0">
                              {Number(p.amount).toLocaleString()}원
                            </span>
                          )}
                        </div>

                        {(p.store_image_url || p.receipt_image_url) && (
                          <div className="grid grid-cols-2 gap-1.5 px-4 pb-3">
                            {p.store_image_url && (
                              <div className="space-y-1">
                                <img
                                  src={p.store_image_url}
                                  alt={`${p.store_name} 가게 사진`}
                                  loading="lazy"
                                  decoding="async"
                                  className="w-full h-36 md:h-44 object-cover rounded-xl border border-slate-200"
                                />
                                <p className="text-[10px] text-center text-slate-500 font-semibold">가게 사진</p>
                              </div>
                            )}
                            {p.receipt_image_url && (
                              <div className="space-y-1">
                                <img
                                  src={p.receipt_image_url}
                                  alt={`${p.store_name} 영수증 사진`}
                                  loading="lazy"
                                  decoding="async"
                                  className="w-full h-36 md:h-44 object-cover rounded-xl border border-slate-200"
                                />
                                <p className="text-[10px] text-center text-slate-500 font-semibold">결제 영수증</p>
                              </div>
                            )}
                          </div>
                        )}

                        <div className="px-4 pb-3 space-y-1.5">
                          <div className="bg-blue-50/70 border border-blue-100 rounded-xl px-3 py-2 text-xs">
                            <p className="font-extrabold text-[#103575]">{p.item_info}</p>
                            <p className="text-[11px] text-slate-600 mt-0.5">
                              이용 키워드: <strong className="text-[#1B56B8]">{p.keyword || '현장 문의'}</strong>
                            </p>
                          </div>
                          {p.message && (
                            <p className="text-xs text-slate-700 leading-relaxed pt-1">{p.message}</p>
                          )}
                        </div>
                      </div>

                      <div className="px-4 py-2.5 border-t border-slate-100 flex items-center justify-between bg-slate-50/60">
                        <span className="text-[10.5px] text-slate-400">
                          댓글 없이 하트로 감사 마음을 전해요
                        </span>
                        <button
                          onClick={() => handleTogglePrepayLike(p)}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold border transition ${
                            isLiked
                              ? 'bg-red-50 text-[#D92027] border-red-200'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <span>{isLiked ? '♥' : '♡'}</span>
                          <span>{Number(p.likes || 0)}</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>

              {hasMorePrepays && (
                <button
                  onClick={() => fetchPrepays(true)}
                  className="w-full py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 transition"
                >
                  선결제 글 더 보기 ({prepays.length} / {homeStats.prepay_count})
                </button>
              )}
            </div>
          )}
        </main>
      )}

      {/* ===== 5. 로그인 전용 페이지 ===== */}
      {view === 'login' && (
        <main className="w-full px-4 md:px-8 lg:px-12 py-5 md:py-8 space-y-5">
          <div className="flex items-center justify-between border-b pb-3">
            <h2 className="text-lg md:text-xl font-extrabold text-[#103575]">로그인 및 신분 인증</h2>
            <button onClick={() => setView('home')} className="text-xs font-bold text-slate-500">
              ← 홈으로
            </button>
          </div>

          <div className="bg-blue-50/90 border border-blue-200 rounded-2xl p-4 md:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-sm font-extrabold text-[#103575]">
                재학생 신분 인증 (교내 웹메일 OTP / 모바일 학생증 수동 인증)
              </p>
              <p className="text-xs text-slate-600">
                이메일·학번 원문 미저장(해시), 수동 인증 사진은 관리자 검수 즉시 영구 파기됩니다.
              </p>
            </div>
            <Link
              href="/verify"
              className="shrink-0 text-center px-5 py-3 rounded-xl bg-[#103575] hover:bg-[#0b2553] text-white text-xs font-extrabold transition"
            >
              웹메일·학생증 인증하기 →
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
            <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-5 md:p-6 space-y-4 flex flex-col justify-between">
              <div>
                <p className="text-sm md:text-base font-extrabold text-[#103575]">재학생 Google 로그인</p>
                <p className="text-[11.5px] md:text-xs text-slate-600 mt-1 leading-relaxed">
                  정산 요청 등록·카풀 신청은 학교 Google 계정(<strong>@sungkyul.ac.kr</strong>) 로그인 후 이용할 수 있습니다.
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

            <div className="bg-red-50/70 border border-red-200 rounded-2xl p-5 md:p-6 space-y-4 flex flex-col justify-between">
              <div>
                <p className="text-sm md:text-base font-extrabold text-[#991B1B]">졸업생(선배) 로그인</p>
                <p className="text-[11.5px] md:text-xs text-slate-600 mt-1 leading-relaxed">
                  ① 일반 개인 Google 계정 로그인<br />
                  ② <strong>졸업증명서</strong> 문서확인번호 포함 인증 완료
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
          </div>

          <button
            onClick={() => setView('guide')}
            className="w-full md:w-auto md:px-6 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold"
          >
            로그인 방법 안내 · 모바일 ID 예시 보기
          </button>
        </main>
      )}

      {/* ===== 6. 재학생/졸업생 인증 ===== */}
      {view === 'verify_student' && (
        <main className="w-full px-4 md:px-8 lg:px-12 py-5 md:py-8 space-y-4">
          <div className="flex items-center justify-between border-b pb-3">
            <h2 className="text-lg md:text-xl font-extrabold text-[#103575]">재학생 인증</h2>
            <button onClick={() => setView('home')} className="text-xs font-bold text-slate-500">← 홈으로</button>
          </div>
          <p className="text-xs md:text-sm text-slate-600">로그인 계정: <strong>{user?.email}</strong></p>

          <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <p className="text-xs text-[#103575] font-bold">
              보안 강화를 위해 교내 웹메일 OTP 인증(또는 마스킹 모바일 학생증 수동 검수)을 권장합니다.
            </p>
            <Link
              href="/verify"
              className="shrink-0 text-center px-4 py-2.5 rounded-xl bg-[#103575] text-white text-xs font-extrabold"
            >
              웹메일 OTP 인증하러 가기 →
            </Link>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start">
            <div className="lg:col-span-5">
              <MobileIdMockup />
            </div>

            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-4 md:p-6 space-y-3.5 shadow-sm">
              <input
                value={stuNickname}
                onChange={(e) => setStuNickname(e.target.value)}
                placeholder="활동 닉네임 (예: 안양의수호자)"
                className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm text-slate-900 bg-white placeholder:text-slate-400"
              />
              <input
                value={stuDept}
                onChange={(e) => setStuDept(e.target.value)}
                placeholder="학과명 (예: 경영학과)"
                className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm text-slate-900 bg-white placeholder:text-slate-400"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  value={stuName}
                  onChange={(e) => setStuName(e.target.value)}
                  placeholder="성명 (실명 비공개)"
                  className="border border-slate-300 rounded-xl px-3 py-2.5 text-sm text-slate-900 bg-white placeholder:text-slate-400"
                />
                <input
                  value={stuNumber}
                  onChange={(e) => setStuNumber(e.target.value)}
                  placeholder="학번 8자리 (예: 00000000)"
                  className="border border-slate-300 rounded-xl px-3 py-2.5 text-sm text-slate-900 bg-white placeholder:text-slate-400"
                />
              </div>
              <p className="text-[11px] md:text-xs text-[#1B56B8]">
                ※ 화면에는 실명 대신 <strong>{stuNickname || '닉네임'} ({stuDept || '경영학과'} {stuNumber.length >= 4 ? `${stuNumber.slice(2, 4)}학번` : 'XX학번'})</strong> 형태로 표시됩니다.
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
            </div>
          </div>
        </main>
      )}

      {view === 'verify_alumni' && (
        <main className="w-full px-4 md:px-8 lg:px-12 py-5 md:py-8 space-y-4">
          <div className="flex items-center justify-between border-b pb-3">
            <h2 className="text-lg md:text-xl font-extrabold text-[#991B1B]">졸업생 인증 (졸업증명서)</h2>
            <button onClick={() => setView('home')} className="text-xs font-bold text-slate-500">← 홈으로</button>
          </div>
          <p className="text-xs md:text-sm text-slate-600">로그인 계정: <strong>{user?.email}</strong></p>

          <div className="bg-red-50/80 border border-red-200 rounded-2xl p-4 text-xs text-[#991B1B] leading-relaxed">
            <strong>위변조 방지 안내:</strong> 하단 16자리 <strong>문서확인번호</strong>(XXXX-XXXX-XXXX-XXXX) 또는 자동발급기 발급 문구(<code>www.webminwon.com</code>)가 보이도록 촬영·첨부해 주세요. 생년월일은 가려도 됩니다.
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-4 md:p-6 grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 shadow-sm">
            <div className="space-y-3">
              <input
                value={stuNickname}
                onChange={(e) => setStuNickname(e.target.value)}
                placeholder="활동 닉네임 (예: 영암선배14)"
                className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm text-slate-900 bg-white placeholder:text-slate-400"
              />
              <input
                value={stuDept}
                onChange={(e) => setStuDept(e.target.value)}
                placeholder="출신 학과명 (예: 경영학과)"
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
            </div>

            <div className="space-y-3 flex flex-col justify-between">
              <div className="space-y-2.5">
                <p className="text-xs font-bold text-slate-700">졸업증명서 사진 첨부 (판독 후 미저장)</p>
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
              </div>
              <button
                disabled={isLoading}
                onClick={() => handleVerifyDocument('alumni')}
                className="w-full py-3.5 rounded-xl bg-[#D92027] text-white text-sm font-extrabold"
              >
                {isLoading ? '판독 및 대조 중...' : '졸업증명서 판독 및 인증 완료'}
              </button>
            </div>
          </div>
        </main>
      )}

      {/* ===== 7. 내 활동/계정 전용 페이지 ===== */}
      {view === 'account' && (
        <main className="w-full px-4 md:px-8 lg:px-12 py-5 md:py-8 space-y-4">
          <div className="flex items-center justify-between border-b pb-3">
            <h2 className="text-lg md:text-xl font-extrabold text-[#103575]">내 활동 · 계정</h2>
            <button onClick={() => setView('home')} className="text-xs font-bold text-slate-500">← 홈으로</button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-6 items-start">
            <div className="md:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 text-sm text-slate-800 space-y-2.5 shadow-sm">
              <p><strong>표시 이름:</strong> <span className="text-[#1B56B8] font-bold">{formatDisplayName(profile)}</span></p>
              <p><strong>이메일:</strong> {user?.email}</p>
              <p><strong>권한:</strong> {profile?.role || 'USER'}</p>
              <p><strong>인증 상태:</strong> {isVerified ? '인증 완료' : '미인증'}</p>
              {!isVerified && (
                <button
                  onClick={() => {
                    const email = (user?.email || '').toLowerCase();
                    setView(email.endsWith('@sungkyul.ac.kr') ? 'verify_student' : 'verify_alumni');
                  }}
                  className="w-full mt-2 py-3 rounded-xl bg-[#D92027] text-white text-sm font-extrabold"
                >
                  본인 인증 완료하기
                </button>
              )}
            </div>

            <div className="md:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Link href="/verify" className="w-full py-4 rounded-xl bg-blue-600 text-white text-sm font-bold text-center">
                웹메일 OTP · 학생증 인증
              </Link>
              <button onClick={() => setView('guide')} className="w-full py-4 rounded-xl bg-amber-100 text-amber-900 text-sm font-bold">
                {user && isVerified && isAlumni ? '선배님 이용 가이드 보기' : '로그인 방법 · 사용법 가이드'}
              </button>
              <button onClick={() => setView('photo_guide')} className="w-full py-4 rounded-xl bg-blue-50 text-[#1B56B8] text-sm font-bold border border-blue-200">
                영수증·사진 인증 안내
              </button>
              <button onClick={() => setView('prepay_guide')} className="w-full py-4 rounded-xl bg-red-50 text-[#D92027] text-sm font-bold border border-red-200">
                선결제 인증 안내
              </button>
              <button onClick={() => setView('privacy')} className="w-full py-4 rounded-xl bg-white border border-slate-300 text-slate-800 text-sm font-bold">
                개인정보 처리방침 보기
              </button>
              <button onClick={() => setView('terms')} className="w-full py-4 rounded-xl bg-slate-200 text-slate-800 text-sm font-bold">
                이용약관 보기
              </button>
              <button onClick={handleLogout} className="w-full py-4 rounded-xl bg-slate-800 text-white text-sm font-bold sm:col-span-2">
                로그아웃
              </button>
            </div>
          </div>
        </main>
      )}

      {/* ===== 8. 상태별 맞춤 가이드 ===== */}
      {view === 'guide' && (
        <main className="w-full px-4 md:px-8 lg:px-12 py-5 md:py-8 space-y-4">
          <div className="flex items-center justify-between border-b pb-3">
            <h2 className="text-lg md:text-xl font-extrabold text-[#103575]">
              {user && isVerified && isAlumni ? '졸업생(선배) 이용 안내' : '로그인 방법 안내 · 사용법 가이드'}
            </h2>
            <button onClick={() => setView('home')} className="text-xs font-bold text-slate-500">← 홈으로</button>
          </div>

          {user && isVerified && isAlumni ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs md:text-sm text-slate-700 leading-relaxed">
                <div className="bg-red-50/70 border border-red-200 rounded-2xl p-5 space-y-2">
                  <p className="font-extrabold text-[#991B1B] text-sm md:text-base">01. 카풀 매칭법</p>
                  <p>• <strong>[태워 주기]</strong> 탭에서 동승 희망 글에 <strong>[매칭하기]</strong>를 누르거나 직접 <strong>[+ 태워 주기]</strong> 글을 작성할 수 있습니다.</p>
                  <p>• 카풀은 순수한 호의에 기반한 무료 동승만을 원칙으로 합니다.</p>
                </div>
                <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-5 space-y-2">
                  <p className="font-extrabold text-[#103575] text-sm md:text-base">02. 후불 교통비 지원법</p>
                  <p>• 증빙 사진 3장이 미리 검증된 요청만 목록에 올라옵니다. 썸네일을 눌러 금액·현장을 확인한 뒤 <strong>[1:1 매칭하기]</strong>를 눌러 주세요.</p>
                  <p>• 매칭 시 계좌가 <strong>5분간</strong> 공개되며, 직접 송금해 주시면 됩니다.</p>
                </div>
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 space-y-2">
                  <p className="font-extrabold text-amber-950 text-sm md:text-base">03. 선결제 안내사항</p>
                  <p>• <strong>[선결제]</strong> 탭에서 가게 이름·메뉴/수량·가게 사진·결제 영수증 사진을 인증해 공유할 수 있습니다.</p>
                  <p>• 후배님들이 댓글 없이 하트(♥)로 감사를 전합니다.</p>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  onClick={() => setView('prepay')}
                  className="w-full sm:w-auto sm:px-8 py-3 rounded-xl bg-[#D92027] text-white text-sm font-extrabold"
                >
                  선결제 커뮤니티 바로 가기
                </button>
                <button
                  onClick={() => setView('prepay_guide')}
                  className="w-full sm:w-auto sm:px-6 py-3 rounded-xl bg-white border border-slate-300 text-slate-700 text-sm font-bold"
                >
                  선결제 인증 안내 보기
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start">
              <div className="lg:col-span-7 space-y-4">
                <div className="bg-blue-50 p-5 rounded-2xl border border-blue-100 text-xs md:text-sm text-slate-700 leading-relaxed space-y-2">
                  <p className="font-extrabold text-[#103575] text-sm md:text-base">재학생 로그인 · 인증 순서</p>
                  <p>1. <strong>/verify</strong> 페이지에서 교내 웹메일(<strong>@sungkyul.ac.kr</strong>) OTP 6자리 인증을 완료합니다.</p>
                  <p>2. 웹메일 이용이 어려운 신입생·휴학생은 얼굴·생년월일을 가린 모바일 학생증으로 수동 검수를 요청할 수 있습니다. (처리 즉시 원본 영구 파기)</p>
                  <p>3. 이동·결제 후 현장·영수증·도착 사진 3장을 첨부하여 후불 정산을 요청합니다.</p>
                </div>

                <div className="bg-red-50/70 p-5 rounded-2xl border border-red-200 text-xs md:text-sm text-slate-700 leading-relaxed space-y-2">
                  <p className="font-extrabold text-[#991B1B] text-sm md:text-base">졸업생(선배) 로그인 · 인증 순서</p>
                  <p>1. 일반 개인 Google 계정으로 로그인합니다.</p>
                  <p>2. 닉네임·출신 학과·성명 입력 후 <strong>졸업증명서</strong>(문서확인번호 포함)를 첨부해 동문 인증을 마칩니다.</p>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <Link href="/verify" className="px-6 py-3 rounded-xl bg-[#103575] text-white text-sm font-bold">
                    재학생 웹메일 인증 가기
                  </Link>
                  <button
                    onClick={() => setView('photo_guide')}
                    className="px-6 py-3 rounded-xl bg-[#1B56B8] text-white text-sm font-bold"
                  >
                    영수증·증빙 사진 안내 보기
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5">
                <MobileIdMockup />
              </div>
            </div>
          )}
        </main>
      )}

      {view === 'photo_guide' && (
        <div className="w-full px-4 md:px-8 lg:px-12 py-5 md:py-8">
          <PhotoGuideView
            onBack={() => setView('home')}
            onOpenPrivacy={() => setView('privacy')}
          />
        </div>
      )}

      {view === 'prepay_guide' && (
        <div className="w-full px-4 md:px-8 lg:px-12 py-5 md:py-8">
          <PrepayGuideView
            onBack={() => setView('prepay')}
            onOpenPrivacy={() => setView('privacy')}
          />
        </div>
      )}

      {/* ===== 9. 개인정보 처리방침 ===== */}
      {view === 'privacy' && (
        <main className="w-full px-4 md:px-8 lg:px-12 py-5 md:py-8 space-y-4 pb-10">
          <div className="flex items-center justify-between border-b pb-3">
            <div>
              <h2 className="text-lg md:text-xl font-extrabold text-[#103575]">개인정보 처리방침</h2>
              <p className="text-[11px] text-slate-500 mt-0.5">시행일: 2027년 1월 1일</p>
            </div>
            <button onClick={() => setView('home')} className="text-xs font-bold text-slate-500">← 홈으로</button>
          </div>

          <div className="bg-white p-5 md:p-7 rounded-2xl border border-slate-200 text-[12px] md:text-[13px] text-slate-700 leading-relaxed space-y-5 shadow-sm">
            <p>
              ‘성결대학교 학생총회 교통비 지원 플랫폼(靈岩聖潔)’(이하 ‘서비스’)의 운영자는 「개인정보 보호법」 제30조에 따라
              이용자의 개인정보를 보호하고 이와 관련한 고충을 신속하고 원활하게 처리하기 위하여 다음과 같이 개인정보 처리방침을
              수립·공개합니다. 본 서비스는 성결대학교의 공식 서비스가 아니며, 재학생이 자발적으로 운영하는 비영리 지원 플랫폼입니다.
            </p>
            <section className="space-y-1.5">
              <h3 className="text-[13px] md:text-sm font-extrabold text-[#103575]">제1조(처리 목적)</h3>
              <ol className="list-decimal list-inside space-y-0.5 text-[11.5px] md:text-xs">
                <li>교내 웹메일 OTP 및 보조 학생증 수동 검수를 통한 재학생·졸업생 자격 확인</li>
                <li>후불 교통비 지원 요청 게시, 선후배 간 1:1 매칭, 직접 송금 및 입금 확인</li>
                <li>무료 카풀, 선결제 인증 커뮤니티, 응원 및 감사 인사 제공</li>
                <li>영수증 중복 청구(해시 대조), 명의 도용, 위·변조 이미지 등 부정 이용 방지</li>
              </ol>
            </section>
            <section className="space-y-1.5">
              <h3 className="text-[13px] md:text-sm font-extrabold text-[#103575]">제2조(해시 보관 및 즉시 파기 원칙)</h3>
              <ol className="list-decimal list-inside space-y-0.5 text-[11.5px] md:text-xs">
                <li>웹메일 OTP·수동 학생증 인증 시 이메일 및 학번 원문은 저장하지 않고 서버 비밀키가 결합된 HMAC-SHA256 해시값만 중복 방지용으로 저장합니다.</li>
                <li>모바일 학생증 임시 이미지는 비공개(Private) 버킷에 업로드되며 관리자 승인 또는 반려 즉시 영구 삭제됩니다.</li>
                <li>영수증 중복 방지용 SHA-256 해시값과 증빙 사진은 행사 종료 후 지체 없이 파기합니다.</li>
                <li>주민등록번호, 카드번호, 전화번호, 타인의 얼굴, 상세 주소는 반드시 가린 뒤 제출해야 합니다.</li>
              </ol>
            </section>
            <section className="space-y-1.5">
              <h3 className="text-[13px] md:text-sm font-extrabold text-[#103575]">제3조(처리 위탁 및 권리 행사)</h3>
              <p className="text-[11.5px] md:text-xs">• 인프라: Supabase, Inc.(DB·인증·스토리지), Vercel Inc.(호스팅), Google LLC(OAuth·SMTP 발송)</p>
              <p className="text-[11.5px] md:text-xs">• 개인정보 침해신고센터: 국번 없이 118 (privacy.kisa.or.kr) / 분쟁조정위원회: 1833-6972</p>
            </section>
          </div>
        </main>
      )}

      {/* ===== 10. 이용약관 ===== */}
      {view === 'terms' && (
        <main className="w-full px-4 md:px-8 lg:px-12 py-5 md:py-8 space-y-4 pb-10">
          <div className="flex items-center justify-between border-b pb-3">
            <div>
              <h2 className="text-lg md:text-xl font-extrabold text-[#103575]">이용약관</h2>
              <p className="text-[11px] text-slate-500 mt-0.5">시행일: 2027년 1월 1일</p>
            </div>
            <button onClick={() => setView('home')} className="text-xs font-bold text-slate-500">← 홈으로</button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-[12px] text-slate-700 leading-relaxed">
            <section className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-1">
              <h3 className="text-[13px] font-extrabold text-[#103575]">제1조(목적 및 비공식성)</h3>
              <p>본 서비스는 성결대학교 학생총회 참석 재학생과 졸업생을 연결하는 비영리·비공식 지원 플랫폼이며, 운영자는 후원금을 보관·중개하지 않습니다.</p>
            </section>
            <section className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-1">
              <h3 className="text-[13px] font-extrabold text-[#103575]">제2조(후불 정산 및 중복 신청 금지)</h3>
              <p>교통비 지원은 실제 이동·결제 후 3종 증빙 사진(현장·영수증·도착)을 먼저 검증받는 후불 정산 방식을 원칙으로 하며, 동일 영수증 중복 청구 및 위·변조 시 영구 제한됩니다.</p>
            </section>
            <section className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-1">
              <h3 className="text-[13px] font-extrabold text-[#103575]">제3조(1:1 매칭 및 계좌 보호)</h3>
              <p>후원 매칭은 졸업생 계정에 한해 가능하며, 계좌 정보는 매칭 시 5분간만 공개됩니다. 무단 캡처·유포는 금지됩니다.</p>
            </section>
            <section className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-1">
              <h3 className="text-[13px] font-extrabold text-[#103575]">제4조(무료 카풀 및 선결제)</h3>
              <p>카풀은 무료 동승만을 원칙으로 하며, 선결제 커뮤니티는 영수증 인증 통과 건만 게시(하트만 지원)됩니다.</p>
            </section>
            <section className="md:col-span-2 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-1">
              <h3 className="text-[13px] font-extrabold text-[#103575]">제5조(개인정보 및 면책)</h3>
              <p>세부 사항은 개인정보 처리방침에 따르며, 이용자 간 직접 송금·카풀 과정에서 발생한 분쟁·사고에 대해 운영자는 법적 책임을 지지 않습니다.</p>
              <button
                onClick={() => setView('privacy')}
                className="text-[11.5px] font-bold text-[#1B56B8] underline underline-offset-2"
              >
                개인정보 처리방침 보기 →
              </button>
            </section>
          </div>
        </main>
      )}

      {/* 모바일 전용 하단 탭 바 */}
      <nav className="fixed bottom-0 left-0 right-0 w-full bg-white border-t border-slate-200 flex justify-around py-2.5 z-30 md:hidden">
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
          className={`flex flex-col items-center gap-1 text-[11px] font-bold transition ${view === 'prepay' || view === 'prepay_guide' ? 'text-[#1B56B8]' : 'text-slate-500'}`}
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
  );
}