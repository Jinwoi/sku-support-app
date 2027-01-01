'use client';

import React from 'react';

interface PrepayGuideViewProps {
  onBack: () => void;
  onOpenPrivacy: () => void;
}

export default function PrepayGuideView({ onBack, onOpenPrivacy }: PrepayGuideViewProps) {
  return (
    <main className="w-full space-y-5 pb-6">
      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
        <div>
          <h2 className="text-lg md:text-xl font-extrabold text-[#103575]">
            선결제 인증 · 영수증 안내
          </h2>
          <p className="text-[11.5px] md:text-xs text-slate-500 mt-0.5">
            자동 판독(OCR) 통과 기준과 개인정보 보호 가리기 방법을 미리 확인해 주세요.
          </p>
        </div>
        <button
          onClick={onBack}
          className="text-xs font-bold text-slate-500 hover:text-slate-800 shrink-0"
        >
          ← 돌아가기
        </button>
      </div>

      <section className="bg-red-50/80 border border-red-200 rounded-2xl p-4 md:p-5 space-y-1.5">
        <div className="flex items-center gap-1.5">
          <span className="bg-[#D92027] text-white text-[10px] font-extrabold px-1.5 py-0.5 rounded">
            필독
          </span>
          <h3 className="text-xs md:text-sm font-extrabold text-[#991B1B]">
            선결제 사진은 커뮤니티에 전체 공개됩니다
          </h3>
        </div>
        <p className="text-[11.5px] md:text-xs text-red-900/90 leading-relaxed">
          첨부하신 <strong>가게 사진</strong>과 <strong>결제 영수증 사진</strong>은 후배님들이
          선결제 내역을 확인할 수 있도록 피드에 그대로 게시됩니다. 업로드 전{' '}
          <strong>카드번호·승인 민감번호·전화번호·서명·타인의 얼굴</strong>은 반드시 가리거나
          모자이크 처리해 주세요.
        </p>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 space-y-4">
          <section className="bg-white border border-slate-200 rounded-2xl p-4 md:p-5 shadow-sm space-y-2.5">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-black bg-blue-100 text-[#1B56B8] px-2 py-0.5 rounded-full">
                01
              </span>
              <h3 className="text-sm md:text-[15px] font-extrabold text-[#103575]">
                가게 사진 첨부 기준
              </h3>
            </div>
            <ul className="text-xs text-slate-700 space-y-1.5 list-disc list-inside leading-relaxed">
              <li>
                후배들이 매장을 바로 찾을 수 있도록 <strong>간판(상호명)과 입구</strong>가
                보이게 촬영해 주세요.
              </li>
              <li>
                매장 내부 카운터나 메뉴판 사진도 가능하지만, <strong>손님·직원 얼굴</strong>이
                정면으로 나오지 않게 피하거나 가려 주세요.
              </li>
            </ul>
          </section>

          <section className="bg-white border border-slate-200 rounded-2xl p-4 md:p-5 shadow-sm space-y-3">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-black bg-red-100 text-[#D92027] px-2 py-0.5 rounded-full">
                02
              </span>
              <h3 className="text-sm md:text-[15px] font-extrabold text-[#103575]">
                결제 영수증 OCR 자동 통과 기준 (2가지 모두 필수)
              </h3>
            </div>

            <div className="space-y-2 text-xs text-slate-700">
              <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 space-y-1">
                <p className="font-extrabold text-emerald-800">
                  ① 상호명 일치 (가장 많이 반려되는 부분)
                </p>
                <p className="leading-relaxed">
                  입력한 <strong>&apos;가게 이름&apos;</strong>이 영수증 텍스트에 그대로 포함되어
                  있어야 합니다. 띄어쓰기·대소문자는 자동으로 무시됩니다.
                </p>
              </div>

              <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3 space-y-1">
                <p className="font-extrabold text-[#103575]">② 결제·금액 정보 포함</p>
                <p className="leading-relaxed">
                  영수증 사진에서 <strong>원 · 합계 · 결제 · 승인 · 금액</strong> 중 하나 이상의
                  단어가 선명하게 읽혀야 합니다.
                </p>
              </div>
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-2xl p-4 md:p-5 shadow-sm space-y-2.5">
            <h3 className="text-sm md:text-[15px] font-extrabold text-[#991B1B]">
              자동 반려되는 대표 사례
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11.5px] md:text-xs">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-0.5">
                <p className="font-bold text-[#D92027]">✕ 약칭·오타로 입력한 경우</p>
                <p className="text-slate-600">
                  영수증은 &apos;스타벅스&apos;인데 입력란에 &apos;스벅&apos;으로 적은 경우
                </p>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-0.5">
                <p className="font-bold text-[#D92027]">✕ 결제 전 화면 캡처</p>
                <p className="text-slate-600">
                  장바구니·주문 확인 전 화면 등 실제 결제가 완료되지 않은 이미지
                </p>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-0.5">
                <p className="font-bold text-[#D92027]">✕ 상호·합계 부분이 잘림</p>
                <p className="text-slate-600">
                  영수증 상단 상호명이나 하단 합계 금액이 화면 밖으로 잘린 사진
                </p>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-0.5">
                <p className="font-bold text-[#D92027]">✕ 빛 반사·구겨짐·흔들림</p>
                <p className="text-slate-600">
                  감열지가 구겨지거나 조명이 반사되어 글자를 판독할 수 없는 사진
                </p>
              </div>
            </div>
          </section>
        </div>

        <section className="lg:col-span-5 bg-[#f4f8fc] border border-slate-200 rounded-2xl p-4 md:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs md:text-sm font-extrabold text-[#103575]">
              영수증 첨부 예시 (마스킹 포함)
            </p>
            <span className="text-[10px] font-bold bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full">
              통과 기준
            </span>
          </div>

          <div className="mx-auto max-w-[300px] bg-white border border-slate-300 rounded-xl shadow-sm p-4 font-mono text-[11px] text-slate-800 space-y-2.5">
            <div className="text-center border-b border-dashed border-slate-300 pb-2 space-y-0.5">
              <p className="text-[13px] font-black text-emerald-700 bg-emerald-50 inline-block px-2 py-0.5 rounded">
                성결카페 안양점
              </p>
              <p className="text-[9.5px] text-slate-500">↑ 입력한 가게 이름과 일치해야 함</p>
              <p className="text-[10px] text-slate-500 pt-1">
                TEL:{' '}
                <span className="bg-slate-900 text-slate-900 px-1 rounded select-none">
                  031-000-0000
                </span>
              </p>
              <p className="text-[10px] text-slate-500">일시: 2027-01-01 14:20</p>
            </div>

            <div className="space-y-1 border-b border-dashed border-slate-300 pb-2">
              <div className="flex justify-between">
                <span>아메리카노 (선결제)</span>
                <span>30개</span>
              </div>
              <div className="flex justify-between font-black text-[12px] bg-blue-50 text-[#103575] px-1.5 py-1 rounded">
                <span>합계 금액</span>
                <span>120,000원</span>
              </div>
              <p className="text-[9.5px] text-[#1B56B8] text-right">↑ &apos;합계/금액/원&apos; 포함</p>
            </div>

            <div className="space-y-1 text-[10.5px]">
              <div className="flex justify-between items-center">
                <span>카드번호:</span>
                <span className="bg-slate-900 text-white px-1.5 py-0.5 rounded text-[9.5px]">
                  가림 처리 필수
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span>결제승인:</span>
                <span className="bg-slate-900 text-white px-1.5 py-0.5 rounded text-[9.5px]">
                  민감번호 가림
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span>서명/연락처:</span>
                <span className="bg-slate-900 text-white px-1.5 py-0.5 rounded text-[9.5px]">
                  가림 처리 필수
                </span>
              </div>
            </div>
          </div>

          <div className="text-[11px] text-slate-600 leading-relaxed space-y-1 pt-1">
            <p className="font-bold text-[#103575]">등록 절차 한눈에 보기</p>
            <p>1. 영수증을 평평한 바닥에 놓고 민감 정보만 가린 뒤 밝은 곳에서 촬영</p>
            <p>2. 가게 이름·메뉴/수량·이용 키워드(예: 영암성결) 입력</p>
            <p>3. OCR 통과 즉시 게시 → 후배님들이 댓글 없이 하트(♥)로 감사 표시</p>
          </div>
        </section>
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
        <button
          onClick={onBack}
          className="flex-1 sm:flex-none sm:px-8 py-3 rounded-xl bg-[#D92027] hover:bg-[#b91c1c] text-white text-sm font-extrabold transition"
        >
          선결제 페이지로 돌아가기
        </button>
        <button
          onClick={onOpenPrivacy}
          className="flex-1 sm:flex-none sm:px-6 py-3 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-bold transition"
        >
          개인정보 처리방침 보기
        </button>
      </div>
    </main>
  );
}