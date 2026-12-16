import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';

// ============================================================================
// 1. 스토리지 키 · 로컬/IndexedDB 영속 유틸리티 · 보안 해시
// ============================================================================

const STORAGE_KEYS = {
  SESSION: 'sportiq_session_v3',
  USERS: 'sportiq_users_v3',
  PROFILE: 'sportiq_profile_v3',
  ANALYSES: 'sportiq_analyses_v3',
  TRAINING: 'sportiq_training_v3',
  CUSTOM_SPORTS: 'sportiq_custom_sports_v3',
  POSTS: 'sportiq_posts_v3',
  STORIES: 'sportiq_stories_v3',
  FOLLOWING: 'sportiq_following_v3',
  SAVED_POSTS: 'sportiq_saved_posts_v3',
  MARKET: 'sportiq_market_v3',
  DM_THREADS: 'sportiq_dm_threads_v3',
  BLOCKED_USERS: 'sportiq_blocked_v3',
  REPORTS: 'sportiq_reports_v3',
  SERVER_CONFIG: 'sportiq_server_config_v3'
};

const LOCAL_AI_DEFAULT_URL = 'http://127.0.0.1:8765';

function readLocal(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed !== null && parsed !== undefined ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

// IndexedDB 기반 하이브리드 AI 분석 결과 저장소
const hybridAnalysisDb = {
  dbName: 'sportiq_hybrid_ai_db',
  storeName: 'analysis_results',
  open() {
    return new Promise((resolve, reject) => {
      if (typeof window === 'undefined' || !window.indexedDB) {
        reject(new Error('IndexedDB를 지원하지 않는 환경입니다.'));
        return;
      }
      const req = window.indexedDB.open(this.dbName, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(this.storeName)) {
          db.createObjectStore(this.storeName, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB 열기 실패'));
    });
  },
  async saveResult(item) {
    try {
      const db = await this.open();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(this.storeName, 'readwrite');
        tx.objectStore(this.storeName).put(item);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error || new Error('IndexedDB 저장 실패'));
      });
    } catch {
      return false;
    }
  },
  async listResults() {
    try {
      const db = await this.open();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(this.storeName, 'readonly');
        const req = tx.objectStore(this.storeName).getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => reject(req.error || new Error('IndexedDB 조회 실패'));
      });
    } catch {
      return [];
    }
  },
  async clearResults() {
    try {
      const db = await this.open();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(this.storeName, 'readwrite');
        tx.objectStore(this.storeName).clear();
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error || new Error('IndexedDB 초기화 실패'));
      });
    } catch {
      return false;
    }
  }
};

async function sha256Hex(text) {
  try {
    if (window.crypto?.subtle) {
      const enc = new TextEncoder().encode(text);
      const buf = await window.crypto.subtle.digest('SHA-256', enc);
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // fallback below
  }
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv_${(h >>> 0).toString(16)}`;
}

function formatKoreanNow() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

// ============================================================================
// 2. React 18 안전 인라인 SVG 아이콘 시스템
// ============================================================================

function IconBase({ children, className = 'w-4 h-4', viewBox = '0 0 24 24', fill = 'none' }) {
  return (
    <svg
      viewBox={viewBox}
      fill={fill}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const Activity = (p) => (
  <IconBase {...p}>
    <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
  </IconBase>
);
const PlusSquare = (p) => (
  <IconBase {...p}>
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <line x1="12" y1="8" x2="12" y2="16" />
    <line x1="8" y1="12" x2="16" y2="12" />
  </IconBase>
);
const GraduationCap = (p) => (
  <IconBase {...p}>
    <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
    <path d="M6 12v5c3 3 9 3 12 0v-5" />
  </IconBase>
);
const Radio = (p) => (
  <IconBase {...p}>
    <circle cx="12" cy="12" r="2" />
    <path d="M16.24 7.76a6 6 0 0 1 0 8.49m-8.48-.01a6 6 0 0 1 0-8.49m11.31-2.82a10 10 0 0 1 0 14.14m-14.14 0a10 10 0 0 1 0-14.14" />
  </IconBase>
);
const HeartPulse = (p) => (
  <IconBase {...p}>
    <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
    <path d="M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27" />
  </IconBase>
);
const Watch = (p) => (
  <IconBase {...p}>
    <circle cx="12" cy="12" r="6" />
    <polyline points="12 10 12 12 13 13" />
    <path d="m16.13 7.66-.81-4.05a2 2 0 0 0-2-1.61h-2.68a2 2 0 0 0-2 1.61l-.78 4.05" />
    <path d="m7.88 16.36.8 4a2 2 0 0 0 2 1.61h2.72a2 2 0 0 0 2-1.61l.81-4.05" />
  </IconBase>
);
const History = (p) => (
  <IconBase {...p}>
    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
    <path d="M3 3v5h5" />
    <path d="M12 7v5l4 2" />
  </IconBase>
);
const TrendingUp = (p) => (
  <IconBase {...p}>
    <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
    <polyline points="16 7 22 7 22 13" />
  </IconBase>
);
const Sparkles = (p) => (
  <IconBase {...p}>
    <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z" />
  </IconBase>
);
const Target = (p) => (
  <IconBase {...p}>
    <circle cx="12" cy="12" r="10" />
    <circle cx="12" cy="12" r="6" />
    <circle cx="12" cy="12" r="2" />
  </IconBase>
);
const LayoutGrid = (p) => (
  <IconBase {...p}>
    <rect x="3" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="14" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
  </IconBase>
);
const ShoppingBag = (p) => (
  <IconBase {...p}>
    <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
    <line x1="3" y1="6" x2="21" y2="6" />
    <path d="M16 10a4 4 0 0 1-8 0" />
  </IconBase>
);
const MessageCircle = (p) => (
  <IconBase {...p}>
    <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
  </IconBase>
);
const Settings = (p) => (
  <IconBase {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
  </IconBase>
);
const Menu = (p) => (
  <IconBase {...p}>
    <line x1="4" y1="6" x2="20" y2="6" />
    <line x1="4" y1="12" x2="20" y2="12" />
    <line x1="4" y1="18" x2="20" y2="18" />
  </IconBase>
);
const X = (p) => (
  <IconBase {...p}>
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </IconBase>
);
const LogIn = (p) => (
  <IconBase {...p}>
    <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
    <polyline points="10 17 15 12 10 7" />
    <line x1="15" y1="12" x2="3" y2="12" />
  </IconBase>
);
const AlertTriangle = (p) => (
  <IconBase {...p}>
    <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
    <line x1="12" y1="9" x2="12" y2="13" />
    <line x1="12" y1="17" x2="12.01" y2="17" />
  </IconBase>
);
const Upload = (p) => (
  <IconBase {...p}>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="17 8 12 3 7 8" />
    <line x1="12" y1="3" x2="12" y2="15" />
  </IconBase>
);
const Play = (p) => (
  <IconBase {...p}>
    <polygon points="5 3 19 12 5 21 5 3" />
  </IconBase>
);
const Pause = (p) => (
  <IconBase {...p}>
    <rect x="6" y="4" width="4" height="16" />
    <rect x="14" y="4" width="4" height="16" />
  </IconBase>
);
const RotateCcw = (p) => (
  <IconBase {...p}>
    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
    <path d="M3 3v5h5" />
  </IconBase>
);
const Download = (p) => (
  <IconBase {...p}>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </IconBase>
);
const Trash2 = (p) => (
  <IconBase {...p}>
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </IconBase>
);
const Edit3 = (p) => (
  <IconBase {...p}>
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
  </IconBase>
);
const Send = (p) => (
  <IconBase {...p}>
    <line x1="22" y1="2" x2="11" y2="13" />
    <polygon points="22 2 15 22 11 13 2 9 22 2" />
  </IconBase>
);
const Search = (p) => (
  <IconBase {...p}>
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </IconBase>
);
const ShieldAlert = (p) => (
  <IconBase {...p}>
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    <line x1="12" y1="8" x2="12" y2="12" />
    <line x1="12" y1="16" x2="12.01" y2="16" />
  </IconBase>
);
const Ban = (p) => (
  <IconBase {...p}>
    <circle cx="12" cy="12" r="10" />
    <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
  </IconBase>
);
const Heart = ({ filled = false, ...p }) => (
  <IconBase {...p} fill={filled ? 'currentColor' : 'none'}>
    <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
  </IconBase>
);
const Bookmark = ({ filled = false, ...p }) => (
  <IconBase {...p} fill={filled ? 'currentColor' : 'none'}>
    <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
  </IconBase>
);
const Plus = (p) => (
  <IconBase {...p}>
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </IconBase>
);
const Video = (p) => (
  <IconBase {...p}>
    <polygon points="23 7 16 12 23 17 23 7" />
    <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
  </IconBase>
);
const Repeat = (p) => (
  <IconBase {...p}>
    <polyline points="17 1 21 5 17 9" />
    <path d="M3 11V9a4 4 0 0 1 4-4h14" />
    <polyline points="7 23 3 19 7 15" />
    <path d="M21 13v2a4 4 0 0 1-4 4H3" />
  </IconBase>
);
const Cpu = (p) => (
  <IconBase {...p}>
    <rect x="4" y="4" width="16" height="16" rx="2" />
    <rect x="9" y="9" width="6" height="6" />
    <line x1="9" y1="1" x2="9" y2="4" />
    <line x1="15" y1="1" x2="15" y2="4" />
    <line x1="9" y1="20" x2="9" y2="23" />
    <line x1="15" y1="20" x2="15" y2="23" />
    <line x1="20" y1="9" x2="23" y2="9" />
    <line x1="20" y1="14" x2="23" y2="14" />
    <line x1="1" y1="9" x2="4" y2="9" />
    <line x1="1" y1="14" x2="4" y2="14" />
  </IconBase>
);
const MapPin = (p) => (
  <IconBase {...p}>
    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
    <circle cx="12" cy="10" r="3" />
  </IconBase>
);

// ============================================================================
// 3. 종목별 분석 기준 카탈로그 및 초기 데이터
// ============================================================================

const SPORT_MODULES = {
  badminton: {
    id: 'badminton',
    name: '배드민턴',
    category: '라켓 스포츠',
    exercises: ['점프 스매시', '하이 클리어', '헤어핀 & 네트 풋워크', '백핸드 드라이브'],
    criteria: ['준비 자세', '스윙 동작 및 팔꿈치 신전', '어깨·체간 회전', '체중 이동 및 착지 자세'],
    shootingGuide:
      '코트 측면 또는 대각선 45°에서 머리부터 발끝, 라켓 스윙 궤적이 모두 담기게 촬영하세요.',
    equipmentClasses: ['racket', 'shuttlecock']
  },
  soccer: {
    id: 'soccer',
    name: '축구',
    category: '구기 종목',
    exercises: ['인스텝 슈팅', '인사이드 패스', '전력 스프린트', '방향 전환 드리블'],
    criteria: ['달리기 자세', '킥 동작 및 스윙 각도', '지지 다리 무릎 안정성', '골반 회전 및 상체 균형'],
    shootingGuide:
      '킥 동작 측면 또는 후방 45°에서 디딤발(지지 다리)과 킥 다리가 모두 보이도록 촬영하세요.',
    equipmentClasses: ['sports_ball']
  },
  basketball: {
    id: 'basketball',
    name: '농구',
    category: '구기 종목',
    exercises: ['점프 슛', '자유투 릴리즈', '레이업 점프', '수비 사이드 스텝'],
    criteria: ['슛 동작 및 팔꿈치 정렬', '점프 자세', '착지 자세 및 무릎 굴곡', '무릎·골반 협응'],
    shootingGuide:
      '슈팅 핸드 측면 45°에서 무릎 굽힘부터 손목 릴리즈 최고점까지 화면 안에 들어오게 촬영하세요.',
    equipmentClasses: ['sports_ball']
  },
  baseball: {
    id: 'baseball',
    name: '야구',
    category: '배팅 · 투구',
    exercises: ['타격 풀스윙', '오버핸드 투구', '내야 포구 스텝'],
    criteria: ['하체 중심 이동', '골반·어깨 회전 분리', '스윙/투구 팔 궤적', '피니시 균형'],
    shootingGuide:
      '타석 측면(오픈 사이드)에서 배트 궤적과 양발 지지폭이 모두 보이도록 촬영하세요.',
    equipmentClasses: ['baseball_bat', 'sports_ball']
  },
  tennis: {
    id: 'tennis',
    name: '테니스',
    category: '라켓 스포츠',
    exercises: ['포핸드 탑스핀', '플랫 서브', '투핸드 백핸드', '발리 스플릿 스텝'],
    criteria: ['스플릿 스텝 준비 자세', '테이크백 및 임팩트 팔 각도', '체중 전방 이동', '팔로우스루 균형'],
    shootingGuide:
      '베이스라인 대각선 방향에서 전신 스텝과 라켓 헤드 경로가 함께 보이도록 촬영하세요.',
    equipmentClasses: ['tennis_racket', 'sports_ball']
  },
  golf: {
    id: 'golf',
    name: '골프',
    category: '스윙 스포츠',
    exercises: ['드라이버 풀스윙', '7번 아이언 샷', '어프로치 피칭'],
    criteria: ['어드레스 척추각 유지', '백스윙 톱 어깨 회전', '다운스윙 하체 리드', '피니시 밸런스'],
    shootingGuide:
      '정면(Face-On) 또는 후방(Down-the-Line)에서 클럽 헤드와 전신이 잘리지 않게 촬영하세요.',
    equipmentClasses: ['golf_club', 'sports_ball']
  },
  running: {
    id: 'running',
    name: '러닝',
    category: '육상 · 지구력',
    exercises: ['미드풋 주법 분석', '인터벌 스프린트', '케이던스 리듬 점검'],
    criteria: ['상체 전경 각도', '팔 흔들기 대칭성', '무릎 리프트 및 착지 안정성', '골반 수평 유지'],
    shootingGuide:
      '트랙 또는 러닝머신 측면에서 5보 이상 연속 보폭이 수평으로 담기게 촬영하세요.',
    equipmentClasses: []
  },
  weight: {
    id: 'weight',
    name: '웨이트 트레이닝',
    category: '근력 · 컨디셔닝',
    exercises: ['바벨 백 스쿼트', '컨벤셔널 데드리프트', '벤치프레스', '오버헤드 프레스'],
    criteria: ['관절 가동 각도', '좌우 무릎/팔꿈치 대칭 균형', '상체 중립 척추각', '하강-상승 템포 일관성'],
    shootingGuide:
      '정면 또는 측면 45°에서 바벨 경로와 무릎·골반·어깨 관절이 가려지지 않게 촬영하세요.',
    equipmentClasses: []
  },
  other: {
    id: 'other',
    name: '기타 (사용자 정의 종목)',
    category: '사용자 정의',
    exercises: ['사용자 직접 입력 동작'],
    criteria: ['사용자 설정 관절 가동 각도', '좌우 대칭 균형', '상체 중심선 안정성', '프레임 간 움직임 일관성'],
    shootingGuide:
      '분석하려는 핵심 관절과 전신이 가려지지 않도록 밝은 조명에서 촬영하세요.',
    equipmentClasses: []
  }
};

const BASE_SPORTS = Object.values(SPORT_MODULES);

const INITIAL_ANALYSES = [
  {
    id: 'ana-seed-1',
    title: '배드민턴 점프 스매시 (초기 기준 기록)',
    sportId: 'badminton',
    sport: '배드민턴',
    exercise: '점프 스매시',
    score: 82,
    date: '2026.12.10 19:20',
    shoulderAngle: 154,
    kneeDeviationDeg: 5.4,
    trunkTiltDeg: 11.2,
    avgConfidencePct: 88,
    cameraNote: '코트 측면 45° · 1080p',
    summary:
      '타점 시 오른쪽 팔꿈치 신전 각도는 154°로 양호하나, 착지 직후 좌우 무릎 각도 편차(5.4°)가 관찰되어 착지 안정화 보강이 필요합니다.'
  },
  {
    id: 'ana-seed-2',
    title: '웨이트 트레이닝 바벨 백 스쿼트 (초기 기준 기록)',
    sportId: 'weight',
    sport: '웨이트 트레이닝',
    exercise: '바벨 백 스쿼트',
    score: 86,
    date: '2026.12.12 20:10',
    shoulderAngle: 94,
    kneeDeviationDeg: 3.1,
    trunkTiltDeg: 14.5,
    avgConfidencePct: 91,
    cameraNote: '정면 대각선 30° · 1080p',
    summary:
      '하강 최저점에서 좌우 무릎 대칭 편차 3.1°로 안정적입니다. 상승 전환 구간에서 상체 전경 각도(14.5°)를 조금 더 세워 코어 압력을 유지하세요.'
  }
];

const INITIAL_TRAINING_PLANS = [
  {
    id: 'trn-seed-1',
    recordedAt: '2026.12.10 19:20',
    sportId: 'badminton',
    sportName: '배드민턴',
    exerciseName: '점프 스매시',
    score: 82,
    sourceLabel: 'AI 동작 분석 자동 생성',
    status: 'active',
    avgConfidencePct: 88,
    aiFeedbackSummary:
      '착지 순간 좌우 무릎 정렬 편차(5.4°) 및 상체 기울기(11.2°) 보완이 감지되어 하체 착지 컨트롤 및 오버헤드 신전 훈련을 배정했습니다.',
    drills: [
      {
        id: 'd-seed-1',
        title: '스플릿 스텝 & 한발 착지 밸런스 홀드',
        purpose: '스매시 착지 후 좌우 무릎 안쪽 말림 방지 및 2구 수비 전환 속도 향상',
        method: '낮은 점프 후 착지 자세에서 무릎·발끝 정렬을 맞춘 채 3초간 정지합니다.',
        repsAndSets: '10회 × 3세트 (좌·우 교대)',
        difficulty: '중급',
        caution: '착지 시 무릎이 엄지발가락 안쪽으로 모이지 않도록 주의하세요.',
        targetMetric: '좌우 무릎 각도 편차 ≤ 3.5°',
        done: false
      },
      {
        id: 'd-seed-2',
        title: '벽면 견갑 상방 회전 & 오버헤드 스윙 궤적',
        purpose: '하이 타점에서의 팔꿈치 신전 가동범위 확보',
        method: '등과 팔꿈치를 벽에 대고 팔을 위로 뻗으며 타점 최고점 자세를 반복합니다.',
        repsAndSets: '12회 × 3세트',
        difficulty: '초급',
        caution: '허리가 과도하게 꺾이지 않도록 복부에 힘을 유지하세요.',
        targetMetric: '타점 팔꿈치 각도 ≥ 160°',
        done: true
      }
    ]
  }
];

const INITIAL_STORIES = [
  {
    id: 'st-1',
    authorName: '김민준 코치',
    handle: '@coach_minjun',
    avatarText: '민',
    ringGradient: 'from-cyan-400 via-blue-500 to-indigo-500',
    timeLabel: '2시간 전',
    sportTag: '배드민턴',
    caption: '오늘 저녁 주니어 스매시 타점 각도 피드백 세션 완료! 착지 밸런스가 핵심입니다.'
  },
  {
    id: 'st-2',
    authorName: '박서연 러너',
    handle: '@seoyeon_run',
    avatarText: '서',
    ringGradient: 'from-pink-500 via-rose-500 to-amber-400',
    timeLabel: '4시간 전',
    sportTag: '러닝',
    caption: '10km 템포런 후 케이던스 & 상체 전경각 AI 체크. 178 spm 유지 성공!'
  },
  {
    id: 'st-3',
    authorName: '이현우 트레이너',
    handle: '@hyunwoo_pt',
    avatarText: '현',
    ringGradient: 'from-emerald-400 via-teal-500 to-cyan-500',
    timeLabel: '6시간 전',
    sportTag: '웨이트 트레이닝',
    caption: '스쿼트 하강 시 골반 좌우 대칭 체크 팁 공유합니다.'
  }
];

const INITIAL_FEED_POSTS = [
  {
    id: 'post-1',
    authorName: '김민준 코치',
    handle: '@coach_minjun',
    avatarText: '민',
    sportName: '배드민턴',
    location: '대구 수성 실내배드민턴장',
    createdAt: '3시간 전',
    caption:
      '점프 스매시 임팩트 순간 팔꿈치 각도를 148°에서 162°로 교정했더니 타점 높이와 라켓 헤드 스피드가 눈에 띄게 좋아졌습니다. 영상 업로드 후 슬로모션 오버레이로 꼭 확인해 보세요!',
    imageUrl: '',
    metricsBadge: '점프 스매시 · 팔꿈치 162° · 좌우편차 2.8°',
    likes: 34,
    likedByMe: false,
    comments: [
      {
        id: 'c-1',
        author: '박서연 러너',
        text: '슬로모션 오버레이로 보니까 타점 차이가 한눈에 보이네요!'
      }
    ]
  },
  {
    id: 'post-2',
    authorName: '박서연 러너',
    handle: '@seoyeon_run',
    avatarText: '서',
    sportName: '러닝',
    location: '대구 신천 수변 트랙',
    createdAt: '어제',
    caption:
      '후반 8km 지점에서 상체가 앞으로 무너지던 습관을 AI 코칭 훈련으로 교정 중입니다. 코어 브레이싱 루틴 2주 차 기록 공유합니다.',
    imageUrl: '',
    metricsBadge: '러닝 · 상체기울기 7.4° · 정확도 89%',
    likes: 21,
    likedByMe: true,
    comments: []
  }
];

const SUGGESTED_COACHES = [
  {
    handle: '@coach_minjun',
    name: '김민준 코치',
    sport: '배드민턴 · 라켓 코칭',
    avatarText: '민'
  },
  {
    handle: '@seoyeon_run',
    name: '박서연 러너',
    sport: '러닝 · 마라톤 페이스',
    avatarText: '서'
  },
  {
    handle: '@hyunwoo_pt',
    name: '이현우 트레이너',
    sport: '웨이트 · 재활 컨디셔닝',
    avatarText: '현'
  },
  {
    handle: '@jihoon_soccer',
    name: '정지훈 선수',
    sport: '축구 · 슈팅 메커니즘',
    avatarText: '지'
  }
];

const INITIAL_MARKET_ITEMS = [
  {
    id: 'mkt-1',
    sellerName: '김민준 코치',
    sellerHandle: '@coach_minjun',
    mannerTemp: 41.2,
    title: '요넥스 아스트록스 88D 프로 4UG5 (거트 27lbs)',
    sportName: '배드민턴',
    price: 165000,
    region: '대구 동구 신천동',
    condition: '거의 새것',
    status: '판매중',
    createdAt: '1시간 전',
    description:
      '보조 라켓으로 보관만 하던 88D 프로입니다. 프레임 도장 까짐이나 크랙 전혀 없으며 원그립 위에 오버그립 감아두었습니다. 직거래 우선입니다.'
  },
  {
    id: 'mkt-2',
    sellerName: '박서연 러너',
    sellerHandle: '@seoyeon_run',
    mannerTemp: 39.5,
    title: '가민 포러너 265 러닝 워치 블랙 (정품 박스풀)',
    sportName: '러닝',
    price: 340000,
    region: '대구 수성구 범어동',
    condition: '상태 양호',
    status: '판매중',
    createdAt: '4시간 전',
    description:
      '상급 모델 기변으로 판매합니다. 액정 보호필름 부착 상태로 사용해서 기스 없고 배터리 효율 최상입니다.'
  },
  {
    id: 'mkt-3',
    sellerName: '이현우 트레이너',
    sellerHandle: '@hyunwoo_pt',
    mannerTemp: 42.8,
    title: 'SBD 니슬리브 L사이즈 + 리프팅 벨트 세트',
    sportName: '웨이트 트레이닝',
    price: 120000,
    region: '대구 중구 동성로',
    condition: '사용감 있음',
    status: '예약중',
    createdAt: '어제',
    description:
      '스쿼트 주 2회 착용 후 세탁·건조 관리했습니다. 사이즈 변경으로 저렴하게 내놓습니다.'
  }
];

const INITIAL_DM_THREADS = [
  {
    id: 'dm-comm-1',
    channel: 'community',
    partnerName: '김민준 코치',
    partnerHandle: '@coach_minjun',
    partnerSport: '배드민턴',
    avatarText: '민',
    unreadCount: 1,
    contextTitle: '피드 · 점프 스매시 타점 피드백',
    messages: [
      {
        id: 'm-1',
        sender: 'partner',
        text: '안녕하세요! 방금 올리신 스매시 영상 분석 점수 82점 봤습니다. 착지 무릎 정렬 훈련 같이 진행해 보세요!',
        time: '14:15'
      }
    ]
  },
  {
    id: 'dm-mkt-1',
    channel: 'market',
    partnerName: '김민준 코치',
    partnerHandle: '@coach_minjun',
    partnerSport: '배드민턴',
    avatarText: '민',
    unreadCount: 0,
    itemId: 'mkt-1',
    itemTitle: '요넥스 아스트록스 88D 프로 4UG5',
    itemPrice: 165000,
    itemRegion: '대구 동구 신천동',
    mannerTemp: 41.2,
    messages: [
      {
        id: 'm-2',
        sender: 'partner',
        text: '안녕하세요! 아스트록스 88D 프로 라켓 직거래 문의 환영합니다. 신천역 인근에서 상태 직접 확인 가능합니다.',
        time: '13:40'
      }
    ]
  }
];

// ============================================================================
// 4. 실제 AI 관절 인식 엔진 (MediaPipe Pose Landmarker - GPU 우선 / CPU 자동 전환)
// ============================================================================

type SportiqJoint = { x: number; y: number; z?: number; confidence?: number; occluded?: boolean; interpolated?: boolean };

const MEDIAPIPE_LANDMARK_MAP = {
  nose: 0,
  lShoulder: 11,
  rShoulder: 12,
  lElbow: 13,
  rElbow: 14,
  lWrist: 15,
  rWrist: 16,
  lHip: 23,
  rHip: 24,
  lKnee: 25,
  rKnee: 26,
  lAnkle: 27,
  rAnkle: 28
};

const SKELETON_EDGES = [
  ['lShoulder', 'rShoulder'],
  ['lShoulder', 'lElbow'],
  ['lElbow', 'lWrist'],
  ['rShoulder', 'rElbow'],
  ['rElbow', 'rWrist'],
  ['lShoulder', 'lHip'],
  ['rShoulder', 'rHip'],
  ['lHip', 'rHip'],
  ['lHip', 'lKnee'],
  ['lKnee', 'lAnkle'],
  ['rHip', 'rKnee'],
  ['rKnee', 'rAnkle']
];

let cachedPoseLandmarker = null;
let cachedPosePromise = null;
let activeDelegateLabel = '';

async function loadMediaPipePoseLandmarker(onStatus = null) {
  if (cachedPoseLandmarker) {
    return {
      landmarker: cachedPoseLandmarker,
      delegate: activeDelegateLabel || 'GPU/CPU',
      modelName: 'MediaPipe Pose Landmarker (Lite Float16)'
    };
  }
  if (cachedPosePromise) return cachedPosePromise;

  cachedPosePromise = (async () => {
    try {
      onStatus?.({
        state: 'loading',
        message: 'MediaPipe Tasks Vision WASM 및 Pose Landmarker 모델 로딩 중...'
      });

      // @ts-expect-error This browser-only ESM module is resolved from the CDN at runtime.
      const vision = await import(
        /* @vite-ignore */
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm'
      );
      const { FilesetResolver, PoseLandmarker } = vision;
      const fileset = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
      );

      const modelAssetPath =
        'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

      let instance = null;
      let usedDelegate = 'GPU';

      try {
        instance = await PoseLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numPoses: 1,
          minPoseDetectionConfidence: 0.45,
          minPosePresenceConfidence: 0.45,
          minTrackingConfidence: 0.45
        });
        usedDelegate = 'GPU';
      } catch {
        onStatus?.({
          state: 'loading',
          message: 'GPU 가속 초기화 불가 → CPU 모드로 자동 전환하여 모델 로드 중...'
        });
        instance = await PoseLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath, delegate: 'CPU' },
          runningMode: 'VIDEO',
          numPoses: 1,
          minPoseDetectionConfidence: 0.45,
          minPosePresenceConfidence: 0.45,
          minTrackingConfidence: 0.45
        });
        usedDelegate = 'CPU';
      }

      cachedPoseLandmarker = instance;
      activeDelegateLabel = usedDelegate;
      onStatus?.({
        state: 'ready',
        message: `MediaPipe Pose Landmarker 준비 완료 (${usedDelegate} 가속)`
      });

      return {
        landmarker: instance,
        delegate: usedDelegate,
        modelName: 'MediaPipe Pose Landmarker (Lite Float16)'
      };
    } catch (err) {
      cachedPosePromise = null;
      const msg =
        err?.message ||
        'MediaPipe Pose Landmarker 모델 리소스를 불러오지 못했습니다. 네트워크 또는 브라우저 WebGL 설정을 확인하세요.';
      onStatus?.({ state: 'error', message: msg });
      throw new Error(msg);
    }
  })();

  return cachedPosePromise;
}

function disposeMediaPipePoseLandmarker() {
  try {
    if (cachedPoseLandmarker && typeof cachedPoseLandmarker.close === 'function') {
      cachedPoseLandmarker.close();
    }
  } catch {
    // ignore cleanup error
  } finally {
    cachedPoseLandmarker = null;
    cachedPosePromise = null;
    activeDelegateLabel = '';
  }
}

function calcAngle3D(a, b, c) {
  if (!a || !b || !c || a.occluded || b.occluded || c.occluded) return null;
  const v1 = { x: a.x - b.x, y: a.y - b.y, z: (a.z || 0) - (b.z || 0) };
  const v2 = { x: c.x - b.x, y: c.y - b.y, z: (c.z || 0) - (b.z || 0) };
  const mag1 = Math.hypot(v1.x, v1.y, v1.z);
  const mag2 = Math.hypot(v2.x, v2.y, v2.z);
  if (mag1 < 1e-5 || mag2 < 1e-5) return null;
  const cos = Math.max(
    -1,
    Math.min(1, (v1.x * v2.x + v1.y * v2.y + v1.z * v2.z) / (mag1 * mag2))
  );
  return Number(((Math.acos(cos) * 180) / Math.PI).toFixed(1));
}

function seekVideoElement(videoEl, targetSec, signal = null) {
  return new Promise<void>((resolve, reject) => {
    if (!videoEl) {
      reject(new Error('분석할 영상 요소를 찾을 수 없습니다.'));
      return;
    }
    if (signal?.aborted) {
      reject(new DOMException('분석이 취소되었습니다.', 'AbortError'));
      return;
    }

    const duration = Number.isFinite(videoEl.duration) ? videoEl.duration : 0;
    const clamped = Math.max(0, Math.min(duration, targetSec));
    if (Math.abs(videoEl.currentTime - clamped) < 0.015 && videoEl.readyState >= 2) {
      resolve();
      return;
    }

    let timer = null;
    const cleanup = () => {
      if (timer) clearTimeout(timer);
      videoEl.removeEventListener('seeked', onSeeked);
      videoEl.removeEventListener('error', onErr);
      signal?.removeEventListener('abort', onAbort);
    };
    const onSeeked = () => {
      if (videoEl.readyState < 2) return;
      cleanup();
      resolve();
    };
    const onErr = () => {
      cleanup();
      reject(new Error('영상 프레임을 디코딩하지 못했습니다. 다른 형식의 영상으로 다시 시도해 주세요.'));
    };
    const onAbort = () => {
      cleanup();
      reject(new DOMException('사용자에 의해 AI 영상 분석이 취소되었습니다.', 'AbortError'));
    };

    timer = setTimeout(() => {
      cleanup();
      reject(new Error('영상 프레임 탐색 시간이 초과되었습니다. 영상 파일이 손상되었거나 브라우저에서 지원하지 않는 코덱일 수 있습니다.'));
    }, 5000);
    videoEl.addEventListener('seeked', onSeeked);
    videoEl.addEventListener('error', onErr);
    signal?.addEventListener('abort', onAbort, { once: true });
    try {
      videoEl.currentTime = clamped;
    } catch (err) {
      cleanup();
      reject(new Error('영상의 특정 구간으로 이동할 수 없습니다.'));
    }
  });
}

// 실제 업로드 영상 프레임에서 MediaPipe 관절 좌표 및 신뢰도 추출
async function runPoseEngineOnVideo({
  videoEl,
  videoId,
  startMs = 0,
  endMs = null,
  frameStride = 3,
  minConfidence = 0.55,
  signal = null,
  onProgress = null,
  onModelStatus = null
}) {
  if (!videoEl || !Number.isFinite(videoEl.duration) || videoEl.duration <= 0) {
    throw new Error('유효한 운동 영상 메타데이터를 읽을 수 없습니다.');
  }

  const { landmarker, delegate, modelName } = await loadMediaPipePoseLandmarker(onModelStatus);

  const durationMs = Math.round(videoEl.duration * 1000);
  const safeStartMs = Math.max(0, Math.min(durationMs - 100, startMs));
  const safeEndMs = endMs
    ? Math.max(safeStartMs + 100, Math.min(durationMs, endMs))
    : durationMs;
  const spanMs = Math.max(100, safeEndMs - safeStartMs);

  const maxSamples = Math.max(8, Math.min(36, Math.round(48 / Math.max(1, frameStride))));
  const stepMs = Math.max(60, Math.floor(spanMs / maxSamples));

  const timestamps = [];
  for (let t = safeStartMs; t <= safeEndMs; t += stepMs) {
    timestamps.push(t);
  }
  if (timestamps.length === 0) timestamps.push(safeStartMs);

  const vw = videoEl.videoWidth || 640;
  const vh = videoEl.videoHeight || 360;
  const scale = vw > 640 ? 640 / vw : 1;
  const offCanvas = document.createElement('canvas');
  offCanvas.width = Math.max(16, Math.round(vw * scale));
  offCanvas.height = Math.max(16, Math.round(vh * scale));
  const offCtx = offCanvas.getContext('2d', { willReadFrequently: false });
  if (!offCtx) throw new Error('영상 분석용 캔버스를 초기화하지 못했습니다. 브라우저 메모리 상태를 확인해 주세요.');

  const originalTime = Number.isFinite(videoEl.currentTime) ? videoEl.currentTime : 0;
  const wasPlaying = !videoEl.paused && !videoEl.ended;
  videoEl.pause();

  const frames = [];
  let detectedFrameCount = 0;
  let confSum = 0;
  let confCount = 0;
  let prevWrist = null;
  let lastMonotonicTs = 0;

  try {
  for (let i = 0; i < timestamps.length; i += 1) {
    if (signal?.aborted) {
      throw new Error('사용자에 의해 AI 영상 분석이 취소되었습니다.');
    }

    const tsMs = timestamps[i];
    await seekVideoElement(videoEl, tsMs / 1000, signal);
    if (signal?.aborted) throw new DOMException('분석이 취소되었습니다.', 'AbortError');

    if (offCtx) {
      offCtx.drawImage(videoEl, 0, 0, offCanvas.width, offCanvas.height);
    }

    lastMonotonicTs = Math.max(lastMonotonicTs + 1, Math.round(performance.now()));
    const result = landmarker.detectForVideo(offCanvas, lastMonotonicTs);
    const rawLandmarks = result?.landmarks?.[0] || null;

    const joints: Record<string, SportiqJoint | null> = {};
    const occludedKeys = [];
    let frameConfSum = 0;
    let frameValidCount = 0;

    Object.entries(MEDIAPIPE_LANDMARK_MAP).forEach(([jointKey, idx]) => {
      const lm = rawLandmarks?.[idx];
      const vis =
        typeof lm?.visibility === 'number'
          ? lm.visibility
          : typeof lm?.presence === 'number'
          ? lm.presence
          : 0;
      const outOfBounds =
        !lm || lm.x < 0.01 || lm.x > 0.99 || lm.y < 0.01 || lm.y > 0.99;

      if (!lm || vis < minConfidence || outOfBounds) {
        joints[jointKey] = null;
        occludedKeys.push(jointKey);
      } else {
        joints[jointKey] = {
          x: Number(lm.x.toFixed(4)),
          y: Number(lm.y.toFixed(4)),
          z: Number((lm.z || 0).toFixed(4)),
          confidence: Number(vis.toFixed(3)),
          occluded: false,
          interpolated: false
        };
        frameConfSum += vis;
        frameValidCount += 1;
        confSum += vis;
        confCount += 1;
      }
    });

    const coreJoints = [joints.lShoulder, joints.rShoulder, joints.lHip, joints.rHip].filter(
      (point): point is SportiqJoint => point !== null
    );
    if (coreJoints.length >= 2) {
      joints.bodyCenter = {
        x: Number((coreJoints.reduce((s, p) => s + p.x, 0) / coreJoints.length).toFixed(4)),
        y: Number((coreJoints.reduce((s, p) => s + p.y, 0) / coreJoints.length).toFixed(4)),
        z: 0,
        confidence: Number(
          (coreJoints.reduce((s, p) => s + p.confidence, 0) / coreJoints.length).toFixed(3)
        ),
        occluded: false,
        interpolated: false
      };
    } else {
      joints.bodyCenter = null;
    }

    const personDetected = frameValidCount >= 5;
    if (personDetected) detectedFrameCount += 1;

    const activeWrist = joints.rWrist || joints.lWrist || null;
    let wristDisplacement = null;
    if (activeWrist && prevWrist) {
      wristDisplacement = Number(
        Math.hypot(activeWrist.x - prevWrist.x, activeWrist.y - prevWrist.y).toFixed(4)
      );
    }
    if (activeWrist) prevWrist = activeWrist;

    frames.push({
      videoId,
      frameIndex: i,
      timestampMs: tsMs,
      timestampSec: Number((tsMs / 1000).toFixed(3)),
      personDetected,
      avgFrameConfidence:
        frameValidCount > 0 ? Number((frameConfSum / frameValidCount).toFixed(3)) : 0,
      joints,
      occludedKeys,
      angles: {
        rElbow: calcAngle3D(joints.rShoulder, joints.rElbow, joints.rWrist),
        lElbow: calcAngle3D(joints.lShoulder, joints.lElbow, joints.lWrist),
        rKnee: calcAngle3D(joints.rHip, joints.rKnee, joints.rAnkle),
        lKnee: calcAngle3D(joints.lHip, joints.lKnee, joints.lAnkle),
        rShoulder: calcAngle3D(joints.rHip, joints.rShoulder, joints.rElbow),
        lShoulder: calcAngle3D(joints.lHip, joints.lShoulder, joints.lElbow)
      },
      wristDisplacement
    });

    onProgress?.(Math.round(((i + 1) / timestamps.length) * 100));
  }

  return {
    videoId,
    modelName,
    delegate,
    totalProcessedFrames: frames.length,
    detectedFrameCount,
    successRatePct:
      frames.length > 0 ? Math.round((detectedFrameCount / frames.length) * 100) : 0,
    avgConfidencePct: confCount > 0 ? Math.round((confSum / confCount) * 100) : 0,
    frames
  };
  } finally {
    try {
      if (Number.isFinite(videoEl.duration) && videoEl.duration > 0) {
        await seekVideoElement(videoEl, originalTime);
      }
      if (wasPlaying && !signal?.aborted) {
        await videoEl.play();
      }
    } catch {
      // 분석 종료 후 미리보기 복원 실패는 분석 결과 자체를 덮어쓰지 않습니다.
    }
  }
}

// ============================================================================
// 5. 로컬 Python FastAPI + ONNX Runtime 객체 탐지 클라이언트 & 데이터 병합기
// ============================================================================

const LOCAL_SERVER_TEMPLATES = {
  'local-ai-server/main.py': `from fastapi import FastAPI, UploadFile, File, Form, BackgroundTasks, HTTPException
from fastapi.middleware.cors import CORSMiddleware
import uuid
from detectors.model_adapter import OnnxSportsDetector
from tracking.object_tracker import SimpleCentroidTracker

app = FastAPI(title="SPORTIQ Local AI Object Detection Server", version="1.0.0")

# 로컬 개발 환경 프론트엔드만 허용 (127.0.0.1 바인딩 전용)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:3000"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

detector = OnnxSportsDetector(model_path="models/sports_detector.onnx", config_path="models/sports_detector.config.json")
JOBS = {}

@app.get("/health")
def health():
    return {
        "status": "ok",
        "model_loaded": detector.is_ready,
        "model_name": detector.model_name,
        "classes": detector.class_names,
    }

@app.get("/api/v1/models")
def get_models():
    return {
        "loaded": detector.is_ready,
        "model_name": detector.model_name,
        "supported_classes": detector.class_names,
        "error": detector.load_error,
    }

@app.post("/api/v1/object-detection/analyze")
async def analyze_video(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    sport_id: str = Form("badminton"),
    start_ms: int = Form(0),
    end_ms: int = Form(0),
    frame_stride: int = Form(3),
    min_confidence: float = Form(0.45),
):
    if not detector.is_ready:
        raise HTTPException(status_code=503, detail=f"ONNX 모델 미로드: {detector.load_error}")
    job_id = f"job-{uuid.uuid4().hex[:10]}"
    raw_bytes = await file.read()
    JOBS[job_id] = {"status": "processing", "progress": 0, "result": None, "error": None}
    background_tasks.add_task(run_job, job_id, raw_bytes, sport_id, start_ms, end_ms, frame_stride, min_confidence)
    return {"job_id": job_id}

@app.get("/api/v1/jobs/{job_id}")
def job_status(job_id: str):
    if job_id not in JOBS:
        raise HTTPException(status_code=404, detail="작업을 찾을 수 없습니다.")
    return {"job_id": job_id, "status": JOBS[job_id]["status"], "progress": JOBS[job_id]["progress"], "error": JOBS[job_id]["error"]}

@app.get("/api/v1/jobs/{job_id}/result")
def job_result(job_id: str):
    if job_id not in JOBS:
        raise HTTPException(status_code=404, detail="작업을 찾을 수 없습니다.")
    if JOBS[job_id]["status"] != "completed":
        raise HTTPException(status_code=409, detail="아직 분석이 완료되지 않았습니다.")
    return JOBS[job_id]["result"]
`,
  'local-ai-server/detectors/base_detector.py': `from abc import ABC, abstractmethod
from typing import List, Dict, Any
import numpy as np

class BaseDetector(ABC):
    @abstractmethod
    def detect(self, frame_bgr: np.ndarray, min_confidence: float = 0.45) -> List[Dict[str, Any]]:
        """실제 프레임에서 정규화된(0~1) 바운딩 박스 탐지 결과 목록을 반환"""
        raise NotImplementedError
`,
  'local-ai-server/tracking/object_tracker.py': `import math

class SimpleCentroidTracker:
    def __init__(self, max_dist: float = 0.18):
        self.max_dist = max_dist
        self.next_id = 1
        self.tracks = {}

    def update(self, detections):
        assigned = []
        for det in detections:
            cx = det["bbox"]["x"] + det["bbox"]["width"] / 2.0
            cy = det["bbox"]["y"] + det["bbox"]["height"] / 2.0
            best_tid = None
            best_dist = self.max_dist
            for tid, prev in self.tracks.items():
                if prev["className"] != det["className"]:
                    continue
                d = math.hypot(cx - prev["cx"], cy - prev["cy"])
                if d < best_dist:
                    best_dist = d
                    best_tid = tid
            if best_tid is None:
                best_tid = f"{det['className']}-{self.next_id}"
                self.next_id += 1
            self.tracks[best_tid] = {"className": det["className"], "cx": cx, "cy": cy}
            det["trackId"] = best_tid
            assigned.append(det)
        return assigned
`,
  'local-ai-server/requirements.txt': `fastapi>=0.111.0
uvicorn[standard]>=0.30.0
python-multipart>=0.0.9
opencv-python-headless>=4.9.0
onnxruntime>=1.18.0
numpy>=1.26.0
pydantic>=2.7.0
`,
  'MODEL_LICENSES.md': `# SPORTIQ AI Model Licenses

1. MediaPipe Pose Landmarker (Browser)
- Source: Google MediaPipe Tasks Vision (pose_landmarker_lite.task)
- Code & Model License: Apache License 2.0
- Purpose: 2D/3D Human Pose Landmark Extraction (33 landmarks)

2. Local Sports Object Detector (Optional Local Python ONNX Server)
- Path: local-ai-server/models/sports_detector.onnx
- Note: Weight files are excluded from Git. Verify dataset & weight license before deploying custom sport detectors (racket, shuttlecock, ball, bat).
`
};

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 2500, externalSignal = null) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const abortFromCaller = () => ctrl.abort();
  if (externalSignal?.aborted) ctrl.abort();
  else externalSignal?.addEventListener('abort', abortFromCaller, { once: true });
  try {
    const res = await fetch(url, { ...options, signal: ctrl.signal });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    if (externalSignal?.aborted) {
      throw new DOMException('사용자에 의해 AI 영상 분석이 취소되었습니다.', 'AbortError');
    }
    if (ctrl.signal.aborted) {
      throw new Error('로컬 AI 서버 응답 시간이 초과되었습니다.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', abortFromCaller);
  }
}

async function checkLocalAiServerStatus(baseUrl = LOCAL_AI_DEFAULT_URL) {
  const cleanUrl = (baseUrl || LOCAL_AI_DEFAULT_URL).replace(/\/+$/, '');
  try {
    const healthRes = await fetchJsonWithTimeout(`${cleanUrl}/health`, {}, 2200);
    if (!healthRes.ok) {
      return {
        connected: false,
        modelLoaded: false,
        modelName: null,
        classes: [],
        message: `로컬 AI 서버 응답 오류 (HTTP ${healthRes.status})`
      };
    }
    const modelsRes = await fetchJsonWithTimeout(`${cleanUrl}/api/v1/models`, {}, 2200);
    const loaded = Boolean(healthRes.data?.model_loaded || modelsRes.data?.loaded);
    const classes = modelsRes.data?.supported_classes || healthRes.data?.classes || [];
    return {
      connected: true,
      modelLoaded: loaded,
      modelName: modelsRes.data?.model_name || healthRes.data?.model_name || 'ONNX Sports Detector',
      classes,
      message: loaded
        ? `로컬 AI 서버 연결됨 · 모델 활성 (${classes.join(', ') || '스포츠 객체'})`
        : '로컬 AI 서버는 실행 중이나 ONNX 객체 모델 가중치가 로드되지 않았습니다.'
    };
  } catch {
    return {
      connected: false,
      modelLoaded: false,
      modelName: null,
      classes: [],
      message: '로컬 AI 서버(127.0.0.1:8765) 미실행 — 브라우저 관절 분석 모드로 동작합니다.'
    };
  }
}

async function requestLocalObjectDetection({
  baseUrl = LOCAL_AI_DEFAULT_URL,
  file,
  sportId,
  startMs = 0,
  endMs = 0,
  frameStride = 3,
  minConfidence = 0.45,
  signal
}) {
  const cleanUrl = (baseUrl || LOCAL_AI_DEFAULT_URL).replace(/\/+$/, '');
  if (signal?.aborted) throw new DOMException('분석이 취소되었습니다.', 'AbortError');

  try {
    const status = await checkLocalAiServerStatus(cleanUrl);
    if (signal?.aborted) throw new DOMException('분석이 취소되었습니다.', 'AbortError');
    if (!status.connected || !status.modelLoaded) {
      return { available: false, reason: status.message, modelName: status.modelName, detections: [], tracks: [] };
    }

    const form = new FormData();
    form.append('file', file);
    form.append('sport_id', sportId);
    form.append('start_ms', String(Math.round(startMs)));
    form.append('end_ms', String(Math.round(endMs)));
    form.append('frame_stride', String(frameStride));
    form.append('min_confidence', String(minConfidence));

    const startRes = await fetchJsonWithTimeout(
      `${cleanUrl}/api/v1/object-detection/analyze`,
      { method: 'POST', body: form },
      180000,
      signal
    );
    if (!startRes.ok || !startRes.data?.job_id) {
      return { available: false, reason: startRes.data?.detail || `로컬 객체 분석 작업 생성 실패 (HTTP ${startRes.status})`, modelName: status.modelName, detections: [], tracks: [] };
    }

    const jobId = startRes.data.job_id;
    for (let attempt = 0; attempt < 120; attempt += 1) {
      if (signal?.aborted) throw new DOMException('분석이 취소되었습니다.', 'AbortError');
      await new Promise<void>((resolve, reject) => {
        let timer = null;
        const cleanup = () => {
          if (timer) clearTimeout(timer);
          signal?.removeEventListener('abort', onAbort);
        };
        const onAbort = () => {
          cleanup();
          reject(new DOMException('분석이 취소되었습니다.', 'AbortError'));
        };
        timer = setTimeout(() => {
          cleanup();
          resolve();
        }, 500);
        signal?.addEventListener('abort', onAbort, { once: true });
      });
      const poll = await fetchJsonWithTimeout(`${cleanUrl}/api/v1/jobs/${jobId}`, {}, 5000, signal);
      if (!poll.ok) throw new Error(`로컬 AI 작업 상태 확인 실패 (HTTP ${poll.status})`);
      if (poll.data?.status === 'failed') {
        return { available: false, reason: poll.data?.error || '로컬 객체 탐지 작업 실패', modelName: status.modelName, detections: [], tracks: [] };
      }
      if (poll.data?.status === 'completed') {
        const finalRes = await fetchJsonWithTimeout(`${cleanUrl}/api/v1/jobs/${jobId}/result`, {}, 10000, signal);
        if (!finalRes.ok) throw new Error(`로컬 AI 분석 결과를 가져오지 못했습니다 (HTTP ${finalRes.status})`);
        const detections = Array.isArray(finalRes.data?.detections) ? finalRes.data.detections : [];
        return { available: true, reason: `로컬 AI 객체 탐지 완료 (${detections.length}건)`, modelName: status.modelName, detections, tracks: Array.isArray(finalRes.data?.tracks) ? finalRes.data.tracks : [] };
      }
    }
    return { available: false, reason: '로컬 AI 서버 처리 시간이 초과되었습니다.', modelName: status.modelName, detections: [], tracks: [] };
  } catch (err) {
    if (signal?.aborted || err?.name === 'AbortError') throw err;
    return { available: false, reason: err?.message || '로컬 AI 서버 통신 중 오류가 발생했습니다.', detections: [], tracks: [] };
  }
}

function mergePoseAndObjectResults({ videoId, poseResult, objectResult }) {
  const detections = Array.isArray(objectResult?.detections) ? objectResult.detections : [];
  return {
    videoId,
    poseModelName: poseResult.modelName,
    poseDelegate: poseResult.delegate,
    objectAvailable: Boolean(objectResult?.available),
    objectReason: objectResult?.reason || '로컬 객체 탐지 미연결',
    objectModelName: objectResult?.modelName || null,
    frames: poseResult.frames.map((pf) => {
      const matchedObjects = detections.filter(
        (det) =>
          det.frameIndex === pf.frameIndex ||
          Math.abs((det.timestampMs ?? -99999) - pf.timestampMs) <= 65
      );
      return {
        ...pf,
        objects: matchedObjects
      };
    })
  };
}

// ============================================================================
// 6. 종목별 키네마틱 분석 & 개인별 AI 피드백 · 개선 훈련 자동 생성기
// ============================================================================

function analyzePoseFramesForSport({
  frames,
  sport,
  exerciseName,
  customSportName = '',
  customCriteria = '',
  goalNote = '',
  objectResult
}) {
  const validFrames = frames.filter((f) => f.personDetected);
  const displaySportName =
    sport.id === 'other' && customSportName.trim() ? customSportName.trim() : sport.name;
  const displayExercise = exerciseName || sport.exercises[0] || '기본 동작';

  if (validFrames.length === 0) {
    return {
      measurable: false,
      score: null,
      displaySportName,
      displayExercise,
      metrics: {
        avgElbowDeg: null,
        maxElbowDeg: null,
        avgKneeDeg: null,
        minKneeDeg: null,
        kneeSymmetryDiffDeg: null,
        elbowSymmetryDiffDeg: null,
        trunkTiltDeg: null,
        peakDisplacement: null
      },
      phases: [],
      goodPoints: [],
      improvementPoints: [
        '영상 프레임에서 전신 관절이 충분히 인식되지 않았습니다. 밝은 배경에서 머리부터 발끝까지 전신이 보이도록 다시 촬영해 주세요.'
      ],
      summary:
        '전신 관절 인식 프레임이 부족하여 관절 각도와 동작 점수를 측정 불가로 처리했습니다.',
      trainingPlan: null,
      goalNote
    };
  }

  const collect = (fn) => validFrames.map(fn).filter((v) => v !== null && Number.isFinite(v));

  const rElbows = collect((f) => f.angles.rElbow);
  const lElbows = collect((f) => f.angles.lElbow);
  const allElbows = [...rElbows, ...lElbows];

  const rKnees = collect((f) => f.angles.rKnee);
  const lKnees = collect((f) => f.angles.lKnee);
  const allKnees = [...rKnees, ...lKnees];

  const avg = (arr) =>
    arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1)) : null;

  const avgElbowDeg = avg(allElbows);
  const maxElbowDeg = allElbows.length ? Number(Math.max(...allElbows).toFixed(1)) : null;
  const avgKneeDeg = avg(allKnees);
  const minKneeDeg = allKnees.length ? Number(Math.min(...allKnees).toFixed(1)) : null;

  const kneeDiffs = validFrames
    .map((f) =>
      f.angles.rKnee !== null && f.angles.lKnee !== null
        ? Math.abs(f.angles.rKnee - f.angles.lKnee)
        : null
    )
    .filter((v) => v !== null);
  const kneeSymmetryDiffDeg = avg(kneeDiffs);

  const elbowDiffs = validFrames
    .map((f) =>
      f.angles.rElbow !== null && f.angles.lElbow !== null
        ? Math.abs(f.angles.rElbow - f.angles.lElbow)
        : null
    )
    .filter((v) => v !== null);
  const elbowSymmetryDiffDeg = avg(elbowDiffs);

  const trunkTilts = validFrames
    .map((f) => {
      const { nose, bodyCenter } = f.joints;
      if (!nose || !bodyCenter) return null;
      const dx = Math.abs(nose.x - bodyCenter.x);
      const dy = Math.max(0.05, Math.abs(bodyCenter.y - nose.y));
      return (Math.atan2(dx, dy) * 180) / Math.PI;
    })
    .filter((v) => v !== null);
  const trunkTiltDeg = avg(trunkTilts);

  const displacements = collect((f) => f.wristDisplacement);
  const peakDisplacement = displacements.length
    ? Number(Math.max(...displacements).toFixed(4))
    : null;

  const peakIdx = validFrames.reduce(
    (best, cur, idx, arr) =>
      (cur.wristDisplacement || 0) > (arr[best].wristDisplacement || 0) ? idx : best,
    0
  );
  const phases = [
    {
      label: '1. 준비 · 시작 구간',
      timeSec: validFrames[0].timestampSec,
      detail: `무릎 평균 ${
        validFrames[0].angles.rKnee ?? validFrames[0].angles.lKnee ?? '측정 불가'
      }° 상태로 초기 자세 진입`
    },
    {
      label: '2. 핵심 임팩트 · 전환 구간',
      timeSec: validFrames[peakIdx].timestampSec,
      detail: `최대 움직임 변화 구간 · 팔꿈치 ${
        validFrames[peakIdx].angles.rElbow ?? validFrames[peakIdx].angles.lElbow ?? '측정 불가'
      }°`
    },
    {
      label: '3. 팔로우스루 · 착지 종료 구간',
      timeSec: validFrames[validFrames.length - 1].timestampSec,
      detail: `종료 시점 관절 인식 신뢰도 ${Math.round(
        validFrames[validFrames.length - 1].avgFrameConfidence * 100
      )}%`
    }
  ];

  const goodPoints = [];
  const improvementPoints = [];
  const drills = [];
  let score = 76;

  if (kneeSymmetryDiffDeg !== null) {
    if (kneeSymmetryDiffDeg <= 4.5) {
      score += 7;
      goodPoints.push(
        `좌우 무릎 각도 편차가 ${kneeSymmetryDiffDeg}°로 안정적이어서 하체 지지 균형이 우수합니다.`
      );
    } else {
      score -= 4;
      improvementPoints.push(
        `좌우 무릎 각도 편차가 ${kneeSymmetryDiffDeg}°로 감지되었습니다. 전환·착지 구간에서 한쪽 다리로 체중이 쏠리는 경향이 있습니다.`
      );
      drills.push({
        id: `drill-sym-${Date.now()}`,
        title: `${displaySportName} 좌우 하체 대칭 스플릿 홀드`,
        purpose: `실측된 좌우 무릎 편차(${kneeSymmetryDiffDeg}°)를 4.0° 이하로 줄여 하체 지지 안정성 강화`,
        method:
          '양발 보폭을 어깨너비 1.3배로 벌려 하강한 뒤 양쪽 무릎 각도를 동일하게 유지하며 3초 정지합니다.',
        repsAndSets: '10회 × 3세트',
        difficulty: '초급',
        caution: '무릎이 안쪽으로 모이지 않도록 발끝 방향과 정렬하세요.',
        targetMetric: '좌우 무릎 각도 편차 ≤ 4.0°',
        done: false
      });
    }
  }

  if (trunkTiltDeg !== null) {
    if (trunkTiltDeg <= 14) {
      score += 6;
      goodPoints.push(
        `상체 중심 기울기가 평균 ${trunkTiltDeg}°로 코어 중심축이 흔들림 없이 유지되었습니다.`
      );
    } else {
      score -= 3;
      improvementPoints.push(
        `동작 중 상체 기울기가 평균 ${trunkTiltDeg}°까지 커졌습니다. 복압 유지와 고관절 힌지 정렬 보완이 필요합니다.`
      );
      drills.push({
        id: `drill-core-${Date.now() + 1}`,
        title: '코어 브레이싱 & 상체 중심선 정렬 루틴',
        purpose: `상체 전경·측방 기울기(${trunkTiltDeg}°) 감소 및 힘 전달 효율 개선`,
        method:
          '거울 또는 측면 카메라 앞에서 척추 중립을 유지한 채 천천히 힙 힌지와 팔 스윙을 분리 수행합니다.',
        repsAndSets: '12회 × 3세트',
        difficulty: '초급',
        caution: '허리에 뻐근함이 느껴지면 가동범위를 줄여 진행하세요.',
        targetMetric: '상체 중심 기울기 ≤ 13°',
        done: false
      });
    }
  }

  if (['badminton', 'tennis', 'baseball', 'golf'].includes(sport.id)) {
    if (maxElbowDeg !== null && maxElbowDeg >= 145) {
      score += 6;
      goodPoints.push(
        `핵심 스윙 구간 최대 팔꿈치 신전 각도가 ${maxElbowDeg}°로 타점 리치가 잘 확보되었습니다.`
      );
    } else if (maxElbowDeg !== null) {
      score -= 3;
      improvementPoints.push(
        `스윙 타점 시 최대 팔꿈치 각도가 ${maxElbowDeg}°로 다소 접혀 있습니다. 임팩트 직전 팔꿈치 신전 타이밍을 조금 더 빠르게 가져가세요.`
      );
      drills.push({
        id: `drill-swing-${Date.now() + 2}`,
        title: `${displayExercise} 하이 타점 팔꿈치 신전 섀도우 스윙`,
        purpose: `타점 팔꿈치 각도(${maxElbowDeg}°)를 150° 이상으로 확장하여 스윙 반경 극대화`,
        method:
          '임팩트 가상 타점을 머리 앞쪽 30cm에 설정하고 팔꿈치가 자연스럽게 펴지는 구간에서 멈춰 확인합니다.',
        repsAndSets: '15회 × 3세트',
        difficulty: '중급',
        caution: '팔꿈치 관절을 과도하게 튕기듯 펴지 말고 부드럽게 신전하세요.',
        targetMetric: '최대 팔꿈치 각도 ≥ 150°',
        done: false
      });
    }
  } else if (['soccer', 'basketball', 'running', 'weight'].includes(sport.id)) {
    if (minKneeDeg !== null && minKneeDeg <= 145) {
      score += 6;
      goodPoints.push(
        `하체 로딩 구간의 최소 무릎 굴곡 각도가 ${minKneeDeg}°로 지면 반발력을 활용하기 좋은 깊이를 형성했습니다.`
      );
    } else if (minKneeDeg !== null) {
      score -= 2;
      improvementPoints.push(
        `하체 로딩 구간의 최소 무릎 각도가 ${minKneeDeg}°로 다소 얕습니다. 고관절과 무릎을 함께 굽혀 탄성 에너지를 더 축적해 보세요.`
      );
      drills.push({
        id: `drill-knee-${Date.now() + 3}`,
        title: `${displayExercise} 템포 하강 & 지면 반발 로딩 훈련`,
        purpose: `무릎 로딩 각도(${minKneeDeg}°) 개선 및 폭발적 추진력 확보`,
        method:
          '3초 동안 천천히 무릎·고관절을 동시에 굽혀 내려간 뒤 1초 만에 빠르게 지면을 밀어 올라옵니다.',
        repsAndSets: '10회 × 3세트',
        difficulty: '중급',
        caution: '무릎 통증이 있으면 통증 없는 각도까지만 수행하세요.',
        targetMetric: '로딩 최소 무릎 각도 105°~135°',
        done: false
      });
    }
  } else if (sport.id === 'other' && customCriteria.trim()) {
    goodPoints.push(
      `사용자 정의 평가 기준("${customCriteria.trim()}")에 맞춰 전신 관절 궤적 데이터를 추출했습니다.`
    );
  }

  if (drills.length === 0) {
    drills.push({
      id: `drill-base-${Date.now() + 4}`,
      title: `${displayExercise} 리듬 일관성 & 전신 협응 강화 루틴`,
      purpose: '현재 측정된 양호한 관절 정렬을 고속·반복 동작에서도 일정하게 유지',
      method:
        '70% 강도로 5회, 90% 강도로 5회 연속 수행하며 시작-임팩트-종료 자세 균형을 점검합니다.',
      repsAndSets: '10회 × 3세트',
      difficulty: '중급',
      caution: '피로 누적 시 자세가 무너지면 세트 간 휴식을 60초 이상 확보하세요.',
      targetMetric: '전 구간 관절 인식 신뢰도 & 정렬 유지',
      done: false
    });
  }

  if (improvementPoints.length === 0) {
    improvementPoints.push(
      '전반적인 관절 정렬이 안정적입니다. 동작 속도를 높였을 때도 동일한 대칭성이 유지되는지 다음 단계 훈련으로 검증하세요.'
    );
  }

  const finalScore = Math.max(45, Math.min(98, Math.round(score)));
  const recordedAt = formatKoreanNow();

  const summary = `[${displaySportName} · ${displayExercise}] 실측 분석 결과: ${
    goodPoints[0] || ''
  } 개선 포인트: ${improvementPoints[0]}${
    objectResult?.available
      ? ` (로컬 AI 객체 탐지 ${objectResult.detections?.length || 0}건 연동됨)`
      : ''
  }`;

  const trainingPlan = {
    id: `trn-${Date.now()}`,
    recordedAt,
    sportId: sport.id,
    sportName: displaySportName,
    exerciseName: displayExercise,
    score: finalScore,
    sourceLabel: 'AI 동작 분석 자동 생성',
    status: 'active',
    avgConfidencePct: Math.round(
      (validFrames.reduce((s, f) => s + f.avgFrameConfidence, 0) / validFrames.length) * 100
    ),
    aiFeedbackSummary: `${improvementPoints[0]} (분석 일시: ${recordedAt})`,
    drills
  };

  return {
    measurable: true,
    score: finalScore,
    displaySportName,
    displayExercise,
    recordedAt,
    metrics: {
      avgElbowDeg,
      maxElbowDeg,
      avgKneeDeg,
      minKneeDeg,
      kneeSymmetryDiffDeg,
      elbowSymmetryDiffDeg,
      trunkTiltDeg,
      peakDisplacement
    },
    phases,
    goodPoints,
    improvementPoints,
    summary,
    trainingPlan,
    goalNote
  };
}

// ============================================================================
// 6-1. 재활 운동 코칭 카탈로그 & 실시간 자세 정확도·진행 방향 판정 엔진
// ============================================================================

const REHAB_EXERCISE_CATALOG = [
  {
    id: 'knee-wall-slide',
    partId: 'knee',
    partLabel: '무릎 · 슬관절 안정화',
    name: '월 슬라이드 / 미니 스쿼트',
    purpose: '무릎 주변 대퇴사두근·둔근 협응 활성화 및 슬개골 정렬 유지',
    shootingGuide: '정면 또는 대각선 45°에서 머리부터 발끝까지 전신이 보이도록 서 주세요.',
    targetMetricType: 'knee',
    safeAngleMin: 115,
    safeAngleMax: 150,
    maxSymmetryDiffDeg: 4.5,
    maxTrunkTiltDeg: 14,
    phases: [
      {
        stage: '1단계 · 가동범위(ROM) & 정렬 인지',
        summary:
          '무릎 각도 115°~150° 범위에서 좌우 무릎이 발끝 방향과 일직선을 유지하며 3초 정지',
        advancementCriteria:
          '자세 정확도 80% 이상 · 좌우 무릎 편차 4.0° 이하로 2회 연속 수행 시 다음 단계 진입'
      },
      {
        stage: '2단계 · 편측 하중 지지 근지구력',
        summary:
          '양발 정렬이 안정되면 환측 다리에 65~70% 체중을 싣고 느린 템포(3초 하강)로 반복',
        advancementCriteria:
          '하강·기립 시 무릎 안쪽 말림(편차 3.0° 이하) 없이 12회 × 3세트 완료 시 다음 단계 진입'
      },
      {
        stage: '3단계 · 기능적 착지 & 스포츠 복귀',
        summary: '낮은 스텝 다운 및 가벼운 스플릿 스텝 착지 컨트롤 훈련으로 전환',
        advancementCriteria:
          '착지 직후 상체 흔들림 및 무릎 정렬 붕괴가 없으면 종목별 풋워크 훈련 복귀'
      }
    ]
  },
  {
    id: 'knee-single-balance',
    partId: 'knee',
    partLabel: '무릎 · 슬관절 안정화',
    name: '한발 균형 밸런스 (Single-Leg Stance)',
    purpose: '무릎·발목 고유수용성 감각 회복 및 지지 다리 미세 흔들림 제어',
    shootingGuide: '정면에서 양쪽 골반과 지지 무릎·발목이 모두 화면 안에 들어오게 촬영해 주세요.',
    targetMetricType: 'balance',
    safeAngleMin: 152,
    safeAngleMax: 174,
    maxSymmetryDiffDeg: 15,
    maxTrunkTiltDeg: 8,
    phases: [
      {
        stage: '1단계 · 정적 한발 지지 안정화',
        summary:
          '지지 무릎을 살짝 굽힌(155°~172°) 상태로 상체 기울기 8° 이내에서 20초 균형 유지',
        advancementCriteria:
          '20초 유지 동안 상체 기울기 8° 이내 · 자세 정확도 80% 이상 달성 시 다음 단계 진입'
      },
      {
        stage: '2단계 · 상지 움직임 결합 동적 밸런스',
        summary:
          '한발 지지 상태에서 양팔 뻗기·시선 좌우 이동을 추가해 코어와 하체 협응 강화',
        advancementCriteria:
          '동적 팔 움직임 중에도 골반과 무릎 정렬이 유지되면 다음 단계 진입'
      },
      {
        stage: '3단계 · 전후방 런지 전환 & 탄성 대비',
        summary: '한발 밸런스에서 가벼운 전방 런지 착지 정지 동작으로 단계 상향',
        advancementCriteria:
          '착지 후 2초 정지 자세가 안정적이면 러닝·점프 기초 훈련으로 전환'
      }
    ]
  },
  {
    id: 'shoulder-scaption',
    partId: 'shoulder',
    partLabel: '어깨 · 회전근개 / 견갑 안정화',
    name: '견갑면 팔 들기 & 벽면 외회전 (Scaption)',
    purpose: '회전근개 활성화 및 어깨 충돌 없는 견갑-상완 리듬 회복',
    shootingGuide:
      '정면 또는 측면 45°에서 양쪽 어깨·팔꿈치·손목과 골반이 함께 보이도록 위치해 주세요.',
    targetMetricType: 'shoulder',
    safeAngleMin: 125,
    safeAngleMax: 168,
    maxSymmetryDiffDeg: 6.0,
    maxTrunkTiltDeg: 9,
    phases: [
      {
        stage: '1단계 · 무통증 가동범위 & 팔꿈치 정렬',
        summary:
          '상체가 옆으로 기울지 않게(9° 이내) 팔꿈치를 125°~165° 범위로 부드럽게 거상',
        advancementCriteria:
          '좌우 상지 대칭 편차 5.0° 이하 · 자세 정확도 80% 이상 달성 시 다음 단계 진입'
      },
      {
        stage: '2단계 · 상단 등척성 홀드 & 신장성 조절',
        summary:
          '목표 거상 위치에서 3초 정지 후 4초에 걸쳐 천천히 내리며 회전근개 제어력 강화',
        advancementCriteria:
          '하강 구간 보상 동작(상체 젖힘) 없이 10회 × 3세트 수행 시 다음 단계 진입'
      },
      {
        stage: '3단계 · 오버헤드 스윙 궤적 연결',
        summary:
          '가벼운 탄성 밴드 저항 외회전 및 배드민턴·테니스 하이 타점 준비 자세로 발전',
        advancementCriteria:
          '165° 이상 오버헤드 신전에서 좌우 균형이 유지되면 스포츠 기술 훈련 복귀'
      }
    ]
  },
  {
    id: 'ankle-calf-balance',
    partId: 'ankle',
    partLabel: '발목 · 염좌 회복 & 균형',
    name: '수직 카프 레이즈 & 발목 정렬 홀드',
    purpose: '발목 내반/외반 불안정성 교정 및 비복근·가자미근 수직 추진 정렬 회복',
    shootingGuide:
      '정면 또는 측면에서 무릎·발목·발끝과 상체 중심선이 모두 보이도록 서 주세요.',
    targetMetricType: 'ankle',
    safeAngleMin: 160,
    safeAngleMax: 178,
    maxSymmetryDiffDeg: 4.5,
    maxTrunkTiltDeg: 7.5,
    phases: [
      {
        stage: '1단계 · 양발 수직 리프트 & 상체 수직성',
        summary:
          '무릎을 안정적으로 편 상태(160°~178°)에서 상체가 앞뒤로 쏠리지 않게(7.5° 이내) 뒤꿈치 거상',
        advancementCriteria:
          '상체 기울기 7.5° 이내 · 좌우 무릎 대칭 4.5° 이하 유지 시 다음 단계 진입'
      },
      {
        stage: '2단계 · 편측 하강(신장성) 컨트롤',
        summary:
          '양발로 올라간 뒤 한발로 체중을 옮겨 3초간 천천히 내려오며 발목 제어력 강화',
        advancementCriteria:
          '하강 시 발목 흔들림 및 상체 기울어짐 없이 10회 × 3세트 완료 시 다음 단계 진입'
      },
      {
        stage: '3단계 · 제자리 바운스 & 방향 전환 준비',
        summary: '낮은 진폭의 양발·한발 리듬 바운스와 스플릿 스텝 착지로 확장',
        advancementCriteria:
          '착지 리듬과 좌우 균형이 안정되면 코트·트랙 훈련으로 복귀'
      }
    ]
  },
  {
    id: 'core-hip-hinge',
    partId: 'core',
    partLabel: '허리 · 코어 중립 안정화',
    name: '스탠딩 힙 힌지 & 코어 브레이싱',
    purpose: '요추 과굴곡 방지 및 고관절 중심 분리 움직임·복압 안정화',
    shootingGuide:
      '정측면(옆모습)에서 어깨·골반·무릎·발목 라인이 선명하게 보이도록 촬영해 주세요.',
    targetMetricType: 'hinge',
    safeAngleMin: 145,
    safeAngleMax: 170,
    maxSymmetryDiffDeg: 5.0,
    maxTrunkTiltDeg: 32,
    phases: [
      {
        stage: '1단계 · 고관절 힌지 패턴 분리',
        summary:
          '무릎을 살짝 굽힌(145°~170°) 상태에서 상체를 12°~32° 범위로 고관절 중심으로 숙이기',
        advancementCriteria:
          '과도한 상체 숙임(32° 초과) 없이 무릎·상체 정렬 정확도 80% 이상 시 다음 단계 진입'
      },
      {
        stage: '2단계 · 힌지 하단 5초 코어 브레이싱',
        summary:
          '목표 힌지 각도에서 복압을 유지한 채 5초 정지 후 둔근 힘으로 수직 복귀',
        advancementCriteria:
          '5초 홀드 동안 상체 각도 흔들림 3° 이내 유지 시 다음 단계 진입'
      },
      {
        stage: '3단계 · 스쿼트·데드리프트 기본 준비 자세 통합',
        summary:
          '힙 힌지 패턴을 스쿼트 하강 및 종목별 낮은 준비 스탠스 자세로 확장',
        advancementCriteria:
          '전신 정렬 유지 상태에서 반복 수행 가능 시 일반 웨이트·종목 훈련 복귀'
      }
    ]
  }
];

function evaluateRehabFrame(joints, exercise) {
  if (!joints || !exercise) {
    return {
      status: 'UNAVAILABLE',
      isCorrect: false,
      primaryAngle: null,
      primaryLabel: '목표 관절 각도',
      symDiff: null,
      trunkTilt: null,
      headline: '전신 관절 인식 대기 중',
      cue: '머리부터 발끝까지 전신이 카메라 프레임 안에 들어오도록 위치를 조정해 주세요.'
    };
  }

  const rKnee = calcAngle3D(joints.rHip, joints.rKnee, joints.rAnkle);
  const lKnee = calcAngle3D(joints.lHip, joints.lKnee, joints.lAnkle);
  const rElbow = calcAngle3D(joints.rShoulder, joints.rElbow, joints.rWrist);
  const lElbow = calcAngle3D(joints.lShoulder, joints.lElbow, joints.lWrist);

  const validKnees = [rKnee, lKnee].filter((v) => v !== null);
  const avgKnee = validKnees.length
    ? Math.round(validKnees.reduce((a, b) => a + b, 0) / validKnees.length)
    : null;
  const kneeSym =
    rKnee !== null && lKnee !== null ? Number(Math.abs(rKnee - lKnee).toFixed(1)) : null;

  const validElbows = [rElbow, lElbow].filter((v) => v !== null);
  const avgElbow = validElbows.length
    ? Math.round(validElbows.reduce((a, b) => a + b, 0) / validElbows.length)
    : null;
  const elbowSym =
    rElbow !== null && lElbow !== null ? Number(Math.abs(rElbow - lElbow).toFixed(1)) : null;

  let trunkTilt = null;
  if (
    joints.nose &&
    !joints.nose.occluded &&
    joints.bodyCenter &&
    !joints.bodyCenter.occluded
  ) {
    const dx = Math.abs(joints.nose.x - joints.bodyCenter.x);
    const dy = Math.max(0.04, Math.abs(joints.bodyCenter.y - joints.nose.y));
    trunkTilt = Number(((Math.atan2(dx, dy) * 180) / Math.PI).toFixed(1));
  }

  const isShoulder = exercise.targetMetricType === 'shoulder';
  const primaryAngle = isShoulder ? avgElbow : avgKnee;
  const primaryLabel = isShoulder ? '팔꿈치·상지 정렬 각도' : '무릎 굴곡·지지 각도';
  const symDiff = isShoulder ? elbowSym : kneeSym;

  if (primaryAngle === null) {
    return {
      status: 'UNAVAILABLE',
      isCorrect: false,
      primaryAngle: null,
      primaryLabel,
      symDiff,
      trunkTilt,
      headline: '주요 재활 관절 가려짐 (측정 불가)',
      cue: `${
        isShoulder ? '어깨·팔꿈치·손목' : '골반·무릎·발목'
      } 관절이 화면에 선명하게 보이도록 각도를 조정해 주세요.`
    };
  }

  const issues = [];
  if (primaryAngle < exercise.safeAngleMin) {
    issues.push(
      isShoulder
        ? `팔 신전 각도(${primaryAngle}°)가 목표 범위(${exercise.safeAngleMin}°~${exercise.safeAngleMax}°)보다 굽혀져 있습니다. 팔을 부드럽게 펴며 올려주세요.`
        : `무릎 각도(${primaryAngle}°)가 안전 범위(${exercise.safeAngleMin}°~${exercise.safeAngleMax}°)보다 깊게 굽혀졌습니다. 조금만 올라오세요.`
    );
  } else if (primaryAngle > exercise.safeAngleMax) {
    issues.push(
      isShoulder
        ? `상지 각도(${primaryAngle}°)가 권장 범위(${exercise.safeAngleMax}°)를 넘었습니다. 어깨가 으쓱 올라가지 않게 조절하세요.`
        : `무릎이 거의 완전히 펴져 있습니다(${primaryAngle}°). 목표 범위(${exercise.safeAngleMin}°~${exercise.safeAngleMax}°)만큼 살짝 굽혀 지지하세요.`
    );
  }

  if (symDiff !== null && symDiff > exercise.maxSymmetryDiffDeg) {
    issues.push(
      `좌우 대칭 편차(${symDiff}°)가 권장 기준(${exercise.maxSymmetryDiffDeg}° 이하)을 초과했습니다. 양쪽에 체중·힘을 균등하게 배분하세요.`
    );
  }

  if (trunkTilt !== null && trunkTilt > exercise.maxTrunkTiltDeg) {
    issues.push(
      `상체 기울기(${trunkTilt}°)가 기준(${exercise.maxTrunkTiltDeg}° 이하)보다 큽니다. 복부에 힘을 주고 중심선을 세워주세요.`
    );
  }

  if (issues.length === 0) {
    return {
      status: 'GOOD',
      isCorrect: true,
      primaryAngle,
      primaryLabel,
      symDiff,
      trunkTilt,
      headline: '✓ 올바른 재활 자세 유지 중',
      cue: `목표 각도(${primaryAngle}°)와 좌우 균형이 안정적입니다. 호흡을 유지하며 천천히 컨트롤하세요.`
    };
  }

  return {
    status: 'ADJUST',
    isCorrect: false,
    primaryAngle,
    primaryLabel,
    symDiff,
    trunkTilt,
    headline: '⚠ 자세 교정 포인트 감지됨',
    cue: issues[0]
  };
}

function buildHandleFromName(name, email = '') {
  const base = (email ? email.split('@')[0] : name || 'sportiq')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 14);
  return `@${base || 'sportiq_member'}`;
}

// ============================================================================
// 7. 대시보드 홈 [dashboard]
// ============================================================================

function DashboardView({
  analyses,
  trainingPlans,
  feedPosts,
  marketItems,
  profile,
  onNavigate
}) {
  const latest = analyses[0] || null;
  const activeDrillsCount = useMemo(
    () =>
      trainingPlans.reduce(
        (sum, p) => sum + (p.drills || []).filter((d) => !d.done).length,
        0
      ),
    [trainingPlans]
  );

  return (
    <div className="space-y-6">
      {/* 히어로 배너 */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0F1E3A] via-[#111827] to-[#0B162C] border border-blue-500/30 p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 text-xs font-extrabold">
            <Cpu className="w-3.5 h-3.5" />
            <span>HYBRID AI SPORTS ANALYTICS · MEDIAPIPE + ONNX</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
            {profile?.displayName || 'SPORTIQ 멤버'}님의 AI 스포츠 퍼포먼스 허브
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            실제 운동 영상을 업로드하면{' '}
            <strong className="text-cyan-300">MediaPipe Pose Landmarker</strong>로 관절
            좌표·각도·대칭성을 추출하고, 개선이 필요한 동작은{' '}
            <strong className="text-emerald-300">훈련 탭</strong>에 개인별 개선 루틴으로 자동
            저장됩니다.
          </p>
          <div className="pt-2 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('new')}
              className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-lg shadow-blue-950/50 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>실제 운동 영상 업로드 &amp; 분석</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('rehab')}
              className="px-4 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <HeartPulse className="w-4 h-4" />
              <span>재활 자세 &amp; 방향 AI 코칭</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('training')}
              className="px-4 py-2.5 rounded-xl bg-[#0B1120] hover:bg-slate-800 border border-slate-700 text-cyan-300 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <GraduationCap className="w-4 h-4" />
              <span>저장된 개선 훈련 ({activeDrillsCount}개 진행중)</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-3 shrink-0">
          <div className="p-3.5 rounded-xl bg-[#0B1120]/90 border border-slate-800">
            <div className="text-[11px] text-slate-400">누적 분석 리포트</div>
            <div className="text-xl font-black text-white mt-0.5">{analyses.length}건</div>
          </div>
          <div className="p-3.5 rounded-xl bg-[#0B1120]/90 border border-slate-800">
            <div className="text-[11px] text-slate-400">자동 생성 훈련</div>
            <div className="text-xl font-black text-cyan-400 mt-0.5">{trainingPlans.length}세트</div>
          </div>
          <div className="p-3.5 rounded-xl bg-[#0B1120]/90 border border-slate-800">
            <div className="text-[11px] text-slate-400">커뮤니티 피드</div>
            <div className="text-xl font-black text-indigo-300 mt-0.5">{feedPosts.length}개</div>
          </div>
          <div className="p-3.5 rounded-xl bg-[#0B1120]/90 border border-slate-800">
            <div className="text-[11px] text-slate-400">중고장터 매물</div>
            <div className="text-xl font-black text-amber-300 mt-0.5">{marketItems.length}건</div>
          </div>
        </div>
      </div>

      {/* 최근 분석 요약 + 자동 저장된 개선 훈련 미리보기 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-[#111827] border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-white">최근 AI 동작 분석 리포트</h2>
            <button
              type="button"
              onClick={() => onNavigate('records')}
              className="text-xs font-bold text-cyan-400 hover:underline cursor-pointer"
            >
              전체 기록 &amp; 비교 →
            </button>
          </div>

          {latest ? (
            <div className="p-4 rounded-xl bg-[#0B1120] border border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 text-[10px] font-bold mr-2">
                    {latest.sport}
                  </span>
                  <span className="text-sm font-extrabold text-white">{latest.exercise}</span>
                </div>
                <span className="text-xs font-mono text-slate-400">{latest.date}</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{latest.summary}</p>
              <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
                <div className="p-2.5 rounded-lg bg-[#111827] border border-slate-800">
                  <div className="text-[10px] text-slate-400">종합 점수</div>
                  <div className="text-base font-black text-cyan-300">
                    {latest.score !== null ? `${latest.score}점` : '측정 불가'}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#111827] border border-slate-800">
                  <div className="text-[10px] text-slate-400">좌우 무릎 편차</div>
                  <div className="text-base font-black text-white">
                    {latest.kneeDeviationDeg !== null && latest.kneeDeviationDeg !== undefined
                      ? `${latest.kneeDeviationDeg}°`
                      : '측정 불가'}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#111827] border border-slate-800">
                  <div className="text-[10px] text-slate-400">관절 인식 신뢰도</div>
                  <div className="text-base font-black text-emerald-400">
                    {latest.avgConfidencePct ? `${latest.avgConfidencePct}%` : '측정 불가'}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-6 rounded-xl bg-[#0B1120] border border-slate-800 text-center text-xs text-slate-400">
              아직 분석 기록이 없습니다. 새 운동 분석 탭에서 영상을 업로드해 시작하세요.
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-[#111827] border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-white">자동 배정된 개선 훈련</h2>
            <button
              type="button"
              onClick={() => onNavigate('training')}
              className="text-xs font-bold text-cyan-400 hover:underline cursor-pointer"
            >
              훈련 탭 열기 →
            </button>
          </div>

          {trainingPlans[0] ? (
            <div className="p-4 rounded-xl bg-[#0B1120] border border-cyan-500/30 space-y-2.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-extrabold text-cyan-300">
                  {trainingPlans[0].sportName} · {trainingPlans[0].exerciseName}
                </span>
                <span className="text-slate-400">{trainingPlans[0].recordedAt}</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {trainingPlans[0].aiFeedbackSummary}
              </p>
              <div className="space-y-1.5 pt-1">
                {trainingPlans[0].drills.slice(0, 2).map((d) => (
                  <div
                    key={d.id}
                    className="px-3 py-2 rounded-lg bg-[#111827] border border-slate-800 flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="font-bold text-slate-200 truncate">{d.title}</span>
                    <span className="text-[10px] font-mono text-cyan-300 shrink-0">
                      {d.repsAndSets}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="p-6 rounded-xl bg-[#0B1120] border border-slate-800 text-center text-xs text-slate-400">
              분석이 완료되면 개선 훈련이 자동으로 저장됩니다.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 8. 영상 위 관절 스켈레톤 + 객체 바운딩 박스 오버레이 분석기
// ============================================================================

function VideoOverlayAnalyzer({
  videoUrl,
  videoMeta,
  mergedResult,
  kinematics,
  mode,
  onSaveTrainingManual,
  showToast
}) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [currentSec, setCurrentSec] = useState(0);
  const [loopEnabled, setLoopEnabled] = useState(false);
  const [loopStartSec, setLoopStartSec] = useState(0);
  const [loopEndSec, setLoopEndSec] = useState(Math.max(1, videoMeta?.durationSec || 5));

  const [layers, setLayers] = useState({
    fullSkeleton: true,
    upperBody: true,
    lowerBody: true,
    jointAngles: true,
    wristTrail: true,
    objectBoxes: true
  });

  useEffect(() => {
    setLoopStartSec(0);
    setLoopEndSec(Math.max(1, Number((videoMeta?.durationSec || 5).toFixed(1))));
  }, [videoMeta]);

  const activeFrame = useMemo(() => {
    const frames = mergedResult?.frames || [];
    if (!frames.length) return null;
    const targetMs = currentSec * 1000;
    let best = frames[0];
    let bestDiff = Math.abs(frames[0].timestampMs - targetMs);
    for (let i = 1; i < frames.length; i += 1) {
      const diff = Math.abs(frames[i].timestampMs - targetMs);
      if (diff < bestDiff) {
        best = frames[i];
        bestDiff = diff;
      }
    }
    return best;
  }, [mergedResult, currentSec]);

  const drawOverlay = useCallback(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;

    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    if (
      canvas.width !== Math.round(rect.width * dpr) ||
      canvas.height !== Math.round(rect.height * dpr)
    ) {
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, rect.width, rect.height);

    if (!activeFrame) {
      ctx.restore();
      return;
    }

    const vw = video.videoWidth || videoMeta?.width || 16;
    const vh = video.videoHeight || videoMeta?.height || 9;
    const videoRatio = vw / vh;
    const boxRatio = rect.width / Math.max(1, rect.height);
    let drawW = rect.width;
    let drawH = rect.height;
    let offsetX = 0;
    let offsetY = 0;
    if (boxRatio > videoRatio) {
      drawH = rect.height;
      drawW = drawH * videoRatio;
      offsetX = (rect.width - drawW) / 2;
    } else {
      drawW = rect.width;
      drawH = drawW / videoRatio;
      offsetY = (rect.height - drawH) / 2;
    }

    const toPx = (pt) => ({ x: offsetX + pt.x * drawW, y: offsetY + pt.y * drawH });
    const upperKeys = new Set([
      'nose',
      'lShoulder',
      'rShoulder',
      'lElbow',
      'rElbow',
      'lWrist',
      'rWrist'
    ]);
    const lowerKeys = new Set(['lHip', 'rHip', 'lKnee', 'rKnee', 'lAnkle', 'rAnkle']);

    const allowKey = (k) => {
      if (layers.fullSkeleton) return true;
      if (layers.upperBody && upperKeys.has(k)) return true;
      if (layers.lowerBody && lowerKeys.has(k)) return true;
      return false;
    };

    if (layers.wristTrail && mergedResult?.frames?.length) {
      const trailPts = mergedResult.frames
        .filter(
          (f) => f.timestampMs <= activeFrame.timestampMs && (f.joints.rWrist || f.joints.lWrist)
        )
        .map((f) => toPx(f.joints.rWrist || f.joints.lWrist));
      if (trailPts.length >= 2) {
        ctx.beginPath();
        ctx.moveTo(trailPts[0].x, trailPts[0].y);
        for (let i = 1; i < trailPts.length; i += 1) {
          ctx.lineTo(trailPts[i].x, trailPts[i].y);
        }
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
    }

    SKELETON_EDGES.forEach(([aKey, bKey]) => {
      if (!allowKey(aKey) || !allowKey(bKey)) return;
      const a = activeFrame.joints[aKey];
      const b = activeFrame.joints[bKey];
      if (!a || !b || a.occluded || b.occluded) return;
      const pa = toPx(a);
      const pb = toPx(b);
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.strokeStyle = '#22D3EE';
      ctx.lineWidth = 3;
      ctx.stroke();
    });

    Object.entries(activeFrame.joints as Record<string, SportiqJoint | null>).forEach(([k, pt]) => {
      if (!pt || pt.occluded) return;
      if (k !== 'bodyCenter' && !allowKey(k)) return;
      const p = toPx(pt);
      ctx.beginPath();
      ctx.arc(p.x, p.y, k === 'bodyCenter' ? 5.5 : 4.5, 0, Math.PI * 2);
      ctx.fillStyle = k === 'bodyCenter' ? '#F43F5E' : '#F8FAFC';
      ctx.strokeStyle = k === 'bodyCenter' ? '#FFE4E6' : '#0284C7';
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();
    });

    if (layers.jointAngles) {
      ctx.font = 'bold 11px sans-serif';
      const angleBadges = [
        { pt: activeFrame.joints.rElbow, val: activeFrame.angles.rElbow, label: 'R팔' },
        { pt: activeFrame.joints.lElbow, val: activeFrame.angles.lElbow, label: 'L팔' },
        { pt: activeFrame.joints.rKnee, val: activeFrame.angles.rKnee, label: 'R무릎' },
        { pt: activeFrame.joints.lKnee, val: activeFrame.angles.lKnee, label: 'L무릎' }
      ];
      angleBadges.forEach(({ pt, val, label }) => {
        if (!pt || pt.occluded || val === null) return;
        const p = toPx(pt);
        const text = `${label} ${val}°`;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
        ctx.fillRect(p.x + 6, p.y - 14, ctx.measureText(text).width + 8, 16);
        ctx.fillStyle = '#67E8F9';
        ctx.fillText(text, p.x + 10, p.y - 2);
      });
    }

    if (layers.objectBoxes && Array.isArray(activeFrame.objects)) {
      activeFrame.objects.forEach((obj) => {
        if (!obj?.bbox) return;
        const bx = offsetX + obj.bbox.x * drawW;
        const by = offsetY + obj.bbox.y * drawH;
        const bw = obj.bbox.width * drawW;
        const bh = obj.bbox.height * drawH;
        ctx.strokeStyle = '#34D399';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(bx, by, bw, bh);
        const tag = `${obj.className} ${Math.round((obj.confidence || 0) * 100)}% ${
          obj.trackId ? `#${obj.trackId}` : ''
        }`;
        ctx.fillStyle = 'rgba(6, 78, 59, 0.88)';
        ctx.fillRect(bx, Math.max(0, by - 18), ctx.measureText(tag).width + 10, 18);
        ctx.fillStyle = '#A7F3D0';
        ctx.fillText(tag, bx + 5, Math.max(13, by - 5));
      });
    }

    ctx.restore();
  }, [activeFrame, layers, mergedResult, videoMeta]);

  useEffect(() => {
    drawOverlay();
  }, [drawOverlay]);

  useEffect(() => {
    const onResize = () => drawOverlay();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [drawOverlay]);

  const handleTogglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.playbackRate = playbackRate;
      v.play();
      setIsPlaying(true);
    } else {
      v.pause();
      setIsPlaying(false);
    }
  };

  const handleRateChange = (rate) => {
    setPlaybackRate(rate);
    if (videoRef.current) {
      videoRef.current.playbackRate = rate;
    }
  };

  const stepFrame = (dir) => {
    const v = videoRef.current;
    const frames = mergedResult?.frames || [];
    if (!v || !frames.length) return;
    v.pause();
    setIsPlaying(false);
    const curIdx = activeFrame ? activeFrame.frameIndex : 0;
    const nextIdx = Math.max(0, Math.min(frames.length - 1, curIdx + dir));
    const nextSec = frames[nextIdx].timestampSec;
    v.currentTime = nextSec;
    setCurrentSec(nextSec);
  };

  const handleTimeUpdate = () => {
    const v = videoRef.current;
    if (!v) return;
    if (loopEnabled && v.currentTime >= loopEndSec) {
      v.currentTime = loopStartSec;
    }
    setCurrentSec(v.currentTime);
  };

  const exportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      videoMeta,
      mergedResult,
      kinematics
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sportiq_analysis_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('실측 관절·객체 분석 JSON 파일이 다운로드되었습니다.', 'success');
  };

  const exportCsv = () => {
    const header = [
      'frameIndex',
      'timestampMs',
      'personDetected',
      'avgConfidence',
      'rElbowDeg',
      'lElbowDeg',
      'rKneeDeg',
      'lKneeDeg',
      'wristDisplacement'
    ].join(',');
    const rows = (mergedResult?.frames || []).map((f) =>
      [
        f.frameIndex,
        f.timestampMs,
        f.personDetected,
        f.avgFrameConfidence,
        f.angles.rElbow ?? '',
        f.angles.lElbow ?? '',
        f.angles.rKnee ?? '',
        f.angles.lKnee ?? '',
        f.wristDisplacement ?? ''
      ].join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sportiq_frames_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('프레임별 관절 데이터 CSV 파일이 다운로드되었습니다.', 'success');
  };

  return (
    <div className="space-y-5">
      {/* 모델 진단 배너 */}
      <div className="bg-[#111827] border border-cyan-500/30 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="p-3 rounded-xl bg-[#0B1120] border border-slate-800">
          <div className="text-[10px] text-slate-400">실제 AI 관절 모델</div>
          <div className="font-extrabold text-cyan-300 mt-0.5 truncate">
            {mergedResult.poseModelName} ({mergedResult.poseDelegate})
          </div>
        </div>
        <div className="p-3 rounded-xl bg-[#0B1120] border border-slate-800">
          <div className="text-[10px] text-slate-400">로컬 객체 탐지 상태</div>
          <div
            className={`font-extrabold mt-0.5 truncate ${
              mergedResult.objectAvailable ? 'text-emerald-300' : 'text-amber-300'
            }`}
          >
            {mergedResult.objectAvailable
              ? mergedResult.objectModelName
              : '미연결 (관절 분석만 활성)'}
          </div>
        </div>
        <div className="p-3 rounded-xl bg-[#0B1120] border border-slate-800">
          <div className="text-[10px] text-slate-400">분석 프레임 / 인식 성공률</div>
          <div className="font-extrabold text-white mt-0.5">
            {mergedResult.frames.length}프레임 · {kinematics.successRatePct ?? 0}% 성공
          </div>
        </div>
        <div className="p-3 rounded-xl bg-[#0B1120] border border-slate-800">
          <div className="text-[10px] text-slate-400">관절 평균 신뢰도</div>
          <div className="font-extrabold text-emerald-400 mt-0.5">
            {kinematics.avgConfidencePct ?? 0}%
          </div>
        </div>
      </div>

      {/* 원본 영상 + 관절·객체 동기화 오버레이 뷰어 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-[#111827] border border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-extrabold text-white">
              영상 위 관절 스켈레톤 &amp; 움직임 궤적 오버레이
            </span>
            {activeFrame && (
              <span className="font-mono text-[11px] text-cyan-300">
                Frame #{activeFrame.frameIndex} · {activeFrame.timestampMs}ms
              </span>
            )}
          </div>

          <div className="relative aspect-video w-full bg-black rounded-2xl overflow-hidden border border-slate-800">
            <video
              ref={videoRef}
              src={videoUrl}
              playsInline
              onTimeUpdate={handleTimeUpdate}
              onEnded={() => setIsPlaying(false)}
              className="w-full h-full object-contain"
            />
            <canvas
              ref={canvasRef}
              className="absolute inset-0 w-full h-full pointer-events-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0B1120] border border-slate-800 rounded-xl p-2.5 text-xs">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleTogglePlay}
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isPlaying ? '일시정지' : '재생'}</span>
              </button>
              <button
                type="button"
                onClick={() => stepFrame(-1)}
                className="px-2.5 py-1.5 rounded-lg bg-[#111827] border border-slate-700 text-slate-200 font-bold cursor-pointer"
                title="이전 샘플 프레임"
              >
                -1F
              </button>
              <button
                type="button"
                onClick={() => stepFrame(1)}
                className="px-2.5 py-1.5 rounded-lg bg-[#111827] border border-slate-700 text-slate-200 font-bold cursor-pointer"
                title="다음 샘플 프레임"
              >
                +1F
              </button>
            </div>

            <div className="flex items-center gap-1">
              {[0.25, 0.5, 1].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => handleRateChange(r)}
                  className={`px-2 py-1 rounded-lg font-mono font-bold text-[11px] cursor-pointer ${
                    playbackRate === r
                      ? 'bg-cyan-500 text-slate-950'
                      : 'bg-[#111827] text-slate-300 border border-slate-700'
                  }`}
                >
                  {r}x
                </button>
              ))}
              <button
                type="button"
                onClick={() => setLoopEnabled((v) => !v)}
                className={`ml-1 px-2.5 py-1 rounded-lg font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer ${
                  loopEnabled
                    ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-300'
                    : 'bg-[#111827] border border-slate-700 text-slate-400'
                }`}
              >
                <Repeat className="w-3 h-3" />
                <span>구간반복</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 text-[11px]">
            {[
              { key: 'fullSkeleton', label: '전체 스켈레톤' },
              { key: 'upperBody', label: '상체 관절' },
              { key: 'lowerBody', label: '하체 관절' },
              { key: 'jointAngles', label: '관절 각도' },
              { key: 'wristTrail', label: '움직임 궤적' },
              { key: 'objectBoxes', label: '장비 바운딩박스' }
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setLayers((prev) => ({ ...prev, [item.key]: !prev[item.key] }))}
                className={`px-2.5 py-1 rounded-full border font-bold cursor-pointer ${
                  layers[item.key]
                    ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-200'
                    : 'bg-[#0B1120] border-slate-800 text-slate-400'
                }`}
              >
                {layers[item.key] ? '✓ ' : ''}
                {item.label}
              </button>
            ))}
          </div>

          {activeFrame && activeFrame.occludedKeys?.length > 0 && (
            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200">
              현재 프레임 가려짐/신뢰도 미달 관절 (정상 좌표로 취급 안 함):{' '}
              <strong>{activeFrame.occludedKeys.join(', ')}</strong>
            </div>
          )}
        </div>

        {/* 우측: 실측 관절 데이터 + 개인별 AI 피드백 + 자동 저장된 개선 훈련 */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-[#111827] border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-cyan-300">
                실측 관절 각도 &amp; 좌우 대칭 분석
              </span>
              {kinematics.score !== null && (
                <span className="px-2.5 py-0.5 rounded-full bg-blue-600/25 border border-blue-400/40 text-blue-200 text-xs font-black">
                  종합 {kinematics.score}점
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-xl bg-[#0B1120] border border-slate-800">
                <div className="text-[11px] text-slate-400">최대 팔꿈치 신전 각도</div>
                <div className="text-base font-black text-white mt-0.5">
                  {kinematics.metrics.maxElbowDeg !== null
                    ? `${kinematics.metrics.maxElbowDeg}°`
                    : '측정 불가'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#0B1120] border border-slate-800">
                <div className="text-[11px] text-slate-400">최소 무릎 굴곡 각도</div>
                <div className="text-base font-black text-white mt-0.5">
                  {kinematics.metrics.minKneeDeg !== null
                    ? `${kinematics.metrics.minKneeDeg}°`
                    : '측정 불가'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#0B1120] border border-slate-800">
                <div className="text-[11px] text-slate-400">좌우 무릎 대칭 편차</div>
                <div className="text-base font-black text-cyan-300 mt-0.5">
                  {kinematics.metrics.kneeSymmetryDiffDeg !== null
                    ? `${kinematics.metrics.kneeSymmetryDiffDeg}°`
                    : '측정 불가'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#0B1120] border border-slate-800">
                <div className="text-[11px] text-slate-400">상체 중심 기울기</div>
                <div className="text-base font-black text-white mt-0.5">
                  {kinematics.metrics.trunkTiltDeg !== null
                    ? `${kinematics.metrics.trunkTiltDeg}°`
                    : '측정 불가'}
                </div>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              {kinematics.goodPoints.length > 0 && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-1">
                  <div className="font-extrabold text-emerald-300">✓ 잘 수행한 부분</div>
                  {kinematics.goodPoints.map((g, i) => (
                    <p key={i} className="text-slate-200 leading-relaxed">
                      • {g}
                    </p>
                  ))}
                </div>
              )}
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-1">
                <div className="font-extrabold text-amber-300">
                  ⚠ 개선이 필요한 부분 &amp; AI 피드백
                </div>
                {kinematics.improvementPoints.map((imp, i) => (
                  <p key={i} className="text-slate-200 leading-relaxed">
                    • {imp}
                  </p>
                ))}
              </div>
            </div>

            {kinematics.trainingPlan && (
              <div className="p-3 rounded-xl bg-blue-600/15 border border-blue-500/35 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-extrabold text-cyan-300 truncate">
                    ✓ 개선 훈련 자동 저장 완료 ({kinematics.trainingPlan.recordedAt})
                  </div>
                  <div className="text-[11px] text-slate-300 truncate">
                    {kinematics.trainingPlan.sportName} · {kinematics.trainingPlan.exerciseName}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onSaveTrainingManual}
                  className="px-3 py-1.5 rounded-lg bg-cyan-500 text-slate-950 font-extrabold text-[11px] shrink-0 cursor-pointer"
                >
                  훈련 탭 확인
                </button>
              </div>
            )}

            {mode === 'expert' && (
              <div className="pt-1 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={exportJson}
                  className="px-3 py-1.5 rounded-xl bg-[#0B1120] border border-slate-700 text-xs font-bold text-cyan-300 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>JSON 결과 내보내기</span>
                </button>
                <button
                  type="button"
                  onClick={exportCsv}
                  className="px-3 py-1.5 rounded-xl bg-[#0B1120] border border-slate-700 text-xs font-bold text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV 프레임 내보내기</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 9. 새 운동 분석 탭 [new] — 실제 운동 영상 업로드 + 하이브리드 AI 분석
// ============================================================================

function NewAnalysisTab({
  mode,
  allSports,
  localAiBaseUrl,
  onSaveAnalysisAndTraining,
  onNavigate,
  showToast
}) {
  const [selectedSportId, setSelectedSportId] = useState(allSports[0]?.id || 'badminton');
  const selectedSport = useMemo(
    () => allSports.find((s) => s.id === selectedSportId) || allSports[0],
    [allSports, selectedSportId]
  );
  const [selectedExercise, setSelectedExercise] = useState(
    selectedSport?.exercises?.[0] || '점프 스매시'
  );
  const [customSportName, setCustomSportName] = useState('');
  const [customCriteria, setCustomCriteria] = useState('');
  const [goalNote, setGoalNote] = useState('');

  const [startSecInput, setStartSecInput] = useState(0);
  const [endSecInput, setEndSecInput] = useState(0);
  const [frameStride, setFrameStride] = useState(3);
  const [minConfidence, setMinConfidence] = useState(0.55);
  const [enablePoseAi, setEnablePoseAi] = useState(true);
  const [enableLocalObjectAi, setEnableLocalObjectAi] = useState(true);

  const fileInputRef = useRef(null);
  const previewVideoRef = useRef(null);
  const abortRef = useRef(null);

  const [videoFile, setVideoFile] = useState(null);
  const [videoUrl, setVideoUrl] = useState('');
  const [videoMeta, setVideoMeta] = useState(null);
  const [uploadError, setUploadError] = useState('');
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewCurrentSec, setPreviewCurrentSec] = useState(0);

  const [localServerStatus, setLocalServerStatus] = useState({
    connected: false,
    modelLoaded: false,
    message: '로컬 AI 서버 상태 확인 중...'
  });
  const [analyzing, setAnalyzing] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [modelStatusText, setModelStatusText] = useState('');
  const [analysisError, setAnalysisError] = useState('');

  const [mergedResult, setMergedResult] = useState(null);
  const [kinematicsResult, setKinematicsResult] = useState(null);

  useEffect(() => {
    setSelectedExercise(selectedSport?.exercises?.[0] || '기본 동작');
  }, [selectedSport]);

  useEffect(() => {
    let alive = true;
    checkLocalAiServerStatus(localAiBaseUrl).then((st) => {
      if (alive) setLocalServerStatus(st);
    });
    return () => {
      alive = false;
    };
  }, [localAiBaseUrl]);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      if (abortRef.current) abortRef.current.abort();
    };
  }, [videoUrl]);

  const handleSelectVideoFile = (file) => {
    setUploadError('');
    setAnalysisError('');
    if (!file) return;

    if (analyzing) abortRef.current?.abort();
    const allowedTypes = ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v'];
    const extOk = /\.(mp4|mov|webm|m4v)$/i.test(file.name);
    const mimeOk = !file.type || allowedTypes.includes(file.type);
    if (!mimeOk || !extOk) {
      setUploadError('지원하지 않는 파일 형식입니다. MP4, MOV, WebM, M4V 파일을 선택해 주세요.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    if (file.size === 0) {
      setUploadError('선택한 파일이 비어 있습니다. 다른 영상 파일을 선택해 주세요.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    const maxBytes = 600 * 1024 * 1024;
    if (file.size > maxBytes) {
      setUploadError('파일 크기가 600MB를 초과합니다. 영상 용량을 줄이거나 짧은 구간으로 잘라 주세요.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const nextUrl = URL.createObjectURL(file);
    setVideoFile(file);
    setVideoUrl(nextUrl);
    setVideoMeta({
      name: file.name,
      sizeMb: Number((file.size / (1024 * 1024)).toFixed(2)),
      type: file.type || '알 수 없음',
      durationSec: 0,
      width: 0,
      height: 0
    });
    setMergedResult(null);
    setKinematicsResult(null);
    setPreviewCurrentSec(0);
    setPreviewPlaying(false);
    setProgressPct(0);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleLoadedMetadata = () => {
    const v = previewVideoRef.current;
    if (!v) return;
    const dur = Number(v.duration);
    const width = Number(v.videoWidth);
    const height = Number(v.videoHeight);
    if (!Number.isFinite(dur) || dur <= 0 || !width || !height) {
      setUploadError('영상 정보를 읽을 수 없습니다. 파일이 손상되었거나 브라우저에서 지원하지 않는 코덱일 수 있습니다.');
      setVideoMeta((prev) => ({ ...(prev || {}), durationSec: 0, width: 0, height: 0 }));
      return;
    }
    setUploadError('');
    setVideoMeta((prev) => ({
      ...(prev || {}),
      durationSec: Number(dur.toFixed(2)),
      width,
      height
    }));
    setStartSecInput(0);
    setEndSecInput(Number(dur.toFixed(2)));
  };

  const handleVideoLoadError = () => {
    setUploadError('브라우저가 이 영상을 재생하거나 분석할 수 없습니다. MP4(H.264/AAC) 또는 WebM 형식으로 변환한 뒤 다시 올려 주세요.');
    setVideoMeta((prev) => ({ ...(prev || {}), durationSec: 0, width: 0, height: 0 }));
    setPreviewPlaying(false);
  };

  const handleClearVideo = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setVideoFile(null);
    setVideoUrl('');
    setVideoMeta(null);
    setMergedResult(null);
    setKinematicsResult(null);
    setUploadError('');
    setAnalysisError('');
    setPreviewPlaying(false);
    setPreviewCurrentSec(0);
    setProgressPct(0);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleStartHybridAnalysis = async () => {
    if (!videoFile || !previewVideoRef.current || !videoMeta?.durationSec || !videoMeta?.width || !videoMeta?.height) {
      setAnalysisError('영상 업로드와 메타데이터 확인이 끝난 뒤 분석을 시작해 주세요.');
      return;
    }
    if (!enablePoseAi) {
      setAnalysisError('관절 인식 엔진이 비활성화되어 있습니다. 최소 1개 이상의 AI 엔진을 켜주세요.');
      return;
    }

    setAnalyzing(true);
    setProgressPct(5);
    setAnalysisError('');
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    try {
      const videoId = `vid-${Date.now()}`;
      const startMs = mode === 'expert' ? Math.max(0, startSecInput * 1000) : 0;
      const endMs =
        mode === 'expert' && endSecInput > startSecInput ? endSecInput * 1000 : null;

      const poseRes = await runPoseEngineOnVideo({
        videoEl: previewVideoRef.current,
        videoId,
        startMs,
        endMs,
        frameStride: mode === 'expert' ? frameStride : 3,
        minConfidence: mode === 'expert' ? minConfidence : 0.55,
        signal: ctrl.signal,
        onProgress: (p) => setProgressPct(Math.min(82, Math.round(p * 0.82))),
        onModelStatus: (st) => setModelStatusText(st.message)
      });

      let objectRes = {
        available: false,
        reason: '전문가 모드에서 객체 탐지가 꺼져 있거나 로컬 서버 미연결 상태',
        detections: [],
        tracks: []
      };

      if (enableLocalObjectAi) {
        if (ctrl.signal.aborted) throw new DOMException('분석이 취소되었습니다.', 'AbortError');
        setProgressPct(88);
        objectRes = await requestLocalObjectDetection({
          baseUrl: localAiBaseUrl,
          file: videoFile,
          sportId: selectedSport.id,
          startMs,
          endMs: endMs || Math.round((videoMeta?.durationSec || 0) * 1000),
          frameStride: mode === 'expert' ? frameStride : 3,
          minConfidence: mode === 'expert' ? minConfidence : 0.45,
          signal: ctrl.signal
        });
      }

      if (ctrl.signal.aborted) throw new DOMException('분석이 취소되었습니다.', 'AbortError');
      const merged = mergePoseAndObjectResults({
        videoId,
        poseResult: poseRes,
        objectResult: objectRes
      });

      const kin: any = analyzePoseFramesForSport({
        frames: poseRes.frames,
        sport: selectedSport,
        exerciseName: selectedExercise,
        customSportName,
        customCriteria,
        goalNote,
        objectResult: objectRes
      });
      kin.successRatePct = poseRes.successRatePct;
      kin.avgConfidencePct = poseRes.avgConfidencePct;

      setMergedResult(merged);
      setKinematicsResult(kin);
      setProgressPct(100);

      await hybridAnalysisDb.saveResult({
        id: videoId,
        savedAt: formatKoreanNow(),
        sportName: kin.displaySportName,
        exerciseName: kin.displayExercise,
        score: kin.score,
        frameCount: poseRes.totalProcessedFrames
      });

      if (kin.measurable && kin.trainingPlan) {
        onSaveAnalysisAndTraining(
          {
            id: `ana-${Date.now()}`,
            title: `${kin.displaySportName} · ${kin.displayExercise}`,
            sportId: selectedSport.id,
            sport: kin.displaySportName,
            exercise: kin.displayExercise,
            score: kin.score,
            date: kin.recordedAt,
            shoulderAngle: kin.metrics.maxElbowDeg,
            kneeDeviationDeg: kin.metrics.kneeSymmetryDiffDeg,
            trunkTiltDeg: kin.metrics.trunkTiltDeg,
            avgConfidencePct: poseRes.avgConfidencePct,
            cameraNote: `${videoMeta?.width || 0}×${videoMeta?.height || 0} · ${
              poseRes.modelName
            }`,
            summary: kin.summary
          },
          kin.trainingPlan
        );
        showToast(
          'AI 관절 분석이 완료되었으며 개선 훈련이 훈련 탭에 자동 저장되었습니다!',
          'success'
        );
      } else {
        showToast('관절 인식 프레임이 부족하여 측정 불가로 처리되었습니다.', 'info');
      }
    } catch (err) {
      setAnalysisError(err?.name === 'AbortError' ? '영상 분석이 취소되었습니다.' : (err?.message || 'AI 영상 분석 중 오류가 발생했습니다.'));
    } finally {
      if (abortRef.current === ctrl) abortRef.current = null;
      setAnalyzing(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* 1단계: 종목 · 세부 동작 · 촬영 안내 */}
      <div className="bg-[#111827] border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-black text-white">
              1. 종목 및 세부 운동 설정 ({mode === 'expert' ? '전문가 모드' : '일반 모드'})
            </h2>
            <p className="text-xs text-slate-400">
              동일한 MediaPipe + ONNX 하이브리드 AI 엔진을 사용하며, 전문가 모드에서는 구간·프레임 간격·신뢰도 임계값을 직접 제어할 수 있습니다.
            </p>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-[11px] font-bold border ${
              localServerStatus.connected && localServerStatus.modelLoaded
                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                : 'bg-slate-800 border-slate-700 text-slate-300'
            }`}
          >
            {localServerStatus.message}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-300">스포츠 종목 선택</label>
            <select
              value={selectedSportId}
              onChange={(e) => setSelectedSportId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#0B1120] border border-slate-700 text-xs text-white"
            >
              {allSports.map((sp) => (
                <option key={sp.id} value={sp.id}>
                  {sp.name} ({sp.category})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-300">세부 동작 선택</label>
            <select
              value={selectedExercise}
              onChange={(e) => setSelectedExercise(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#0B1120] border border-slate-700 text-xs text-white"
            >
              {(selectedSport?.exercises || []).map((ex) => (
                <option key={ex} value={ex}>
                  {ex}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-300">개인 분석 목표 메모 (선택)</label>
            <input
              type="text"
              value={goalNote}
              onChange={(e) => setGoalNote(e.target.value)}
              placeholder="예: 스매시 착지 후 좌우 흔들림 줄이기"
              className="w-full px-3 py-2.5 rounded-xl bg-[#0B1120] border border-slate-700 text-xs text-white"
            />
          </div>
        </div>

        {selectedSport?.id === 'other' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3.5 rounded-xl bg-[#0B1120] border border-cyan-500/35">
            <div className="space-y-1">
              <label className="text-xs font-bold text-cyan-300">직접 입력 종목명</label>
              <input
                type="text"
                value={customSportName}
                onChange={(e) => setCustomSportName(e.target.value)}
                placeholder="예: 탁구, 배구 스파이크, 태권도 발차기"
                className="w-full px-3 py-2 rounded-xl bg-[#111827] border border-slate-700 text-xs text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-cyan-300">사용자 정의 평가 기준</label>
              <input
                type="text"
                value={customCriteria}
                onChange={(e) => setCustomCriteria(e.target.value)}
                placeholder="예: 디딤발 무릎 안정성 및 팔 스윙 궤적"
                className="w-full px-3 py-2 rounded-xl bg-[#111827] border border-slate-700 text-xs text-white"
              />
            </div>
          </div>
        )}

        <div className="p-3 rounded-xl bg-[#0B1120] border border-slate-800 text-xs text-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span>
            <strong className="text-cyan-300">촬영 가이드:</strong> {selectedSport?.shootingGuide}
          </span>
          <span className="text-[11px] text-slate-400 shrink-0">
            평가 항목: {(selectedSport?.criteria || []).join(' · ')}
          </span>
        </div>

        {mode === 'expert' && (
          <div className="p-4 rounded-xl bg-[#0B1120] border border-cyan-500/35 space-y-3">
            <div className="text-xs font-extrabold text-cyan-300">
              전문가 모드 세부 제어 (분석 구간 · 샘플링 간격 · 신뢰도 임계값 · 엔진 토글)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="text-[11px] text-slate-400">시작 시간 (초)</label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={startSecInput}
                  onChange={(e) => setStartSecInput(Number(e.target.value))}
                  className="w-full mt-1 px-2.5 py-1.5 rounded-lg bg-[#111827] border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400">종료 시간 (초)</label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={endSecInput}
                  onChange={(e) => setEndSecInput(Number(e.target.value))}
                  className="w-full mt-1 px-2.5 py-1.5 rounded-lg bg-[#111827] border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400">프레임 간격 (Stride)</label>
                <input
                  type="number"
                  min="1"
                  max="10"
                  value={frameStride}
                  onChange={(e) => setFrameStride(Number(e.target.value) || 3)}
                  className="w-full mt-1 px-2.5 py-1.5 rounded-lg bg-[#111827] border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400">최소 신뢰도 (0.3~0.9)</label>
                <input
                  type="number"
                  min="0.3"
                  max="0.9"
                  step="0.05"
                  value={minConfidence}
                  onChange={(e) => setMinConfidence(Number(e.target.value) || 0.55)}
                  className="w-full mt-1 px-2.5 py-1.5 rounded-lg bg-[#111827] border border-slate-700 text-white"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enablePoseAi}
                  onChange={(e) => setEnablePoseAi(e.target.checked)}
                />
                <span>브라우저 관절 인식 (MediaPipe Pose)</span>
              </label>
              <label className="inline-flex items-center gap-1.5 text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableLocalObjectAi}
                  onChange={(e) => setEnableLocalObjectAi(e.target.checked)}
                />
                <span>로컬 AI 서버 장비·공 추적 (ONNX)</span>
              </label>
            </div>
          </div>
        )}
      </div>

      {/* 2단계: 실제 운동 영상 업로드 및 미리보기 */}
      <div className="bg-[#111827] border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-black text-white">
              2. 실제 운동 영상 업로드 &amp; 미리보기
            </h2>
            <p className="text-xs text-slate-400">
              지원 형식: MP4, MOV, WebM, M4V (최대 600MB) · 선택 후 영상 길이와 화면을 확인한 뒤 AI 분석을 시작하세요.
            </p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="video/mp4,video/quicktime,video/webm,video/x-m4v,.mp4,.mov,.webm,.m4v"
            onChange={(e) => handleSelectVideoFile(e.target.files?.[0])}
            className="hidden"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>{videoFile ? '다른 영상으로 변경' : '운동 영상 파일 선택'}</span>
            </button>
            {videoFile && (
              <button
                type="button"
                onClick={handleClearVideo}
                className="px-3 py-2 rounded-xl bg-[#0B1120] border border-slate-700 text-xs font-bold text-rose-300 cursor-pointer"
              >
                영상 삭제
              </button>
            )}
          </div>
        </div>

        {uploadError && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{uploadError}</span>
          </div>
        )}

        {!videoUrl ? (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-12 px-4 rounded-2xl border-2 border-dashed border-slate-700 hover:border-cyan-400/60 bg-[#0B1120]/70 text-center space-y-2 transition cursor-pointer"
          >
            <Video className="w-10 h-10 text-cyan-400 mx-auto" />
            <div className="text-sm font-extrabold text-white">
              클릭하여 내 컴퓨터 또는 스마트폰의 운동 영상을 선택하세요
            </div>
            <div className="text-xs text-slate-400">
              선택한 영상은 외부로 전송되지 않고 브라우저에서 즉시 미리보기 및 관절 추출이 진행됩니다.
            </div>
          </button>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-7 space-y-2">
              <div className="aspect-video w-full bg-black rounded-2xl overflow-hidden border border-slate-800">
                <video
                  ref={previewVideoRef}
                  src={videoUrl}
                  playsInline
                  preload="metadata"
                  onLoadedMetadata={handleLoadedMetadata}
                  onError={handleVideoLoadError}
                  onTimeUpdate={() =>
                    setPreviewCurrentSec(previewVideoRef.current?.currentTime || 0)
                  }
                  onEnded={() => setPreviewPlaying(false)}
                  className="w-full h-full object-contain"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0B1120] border border-slate-800 rounded-xl px-3 py-2 text-xs">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const v = previewVideoRef.current;
                      if (!v) return;
                      if (v.paused) {
                        v.play();
                        setPreviewPlaying(true);
                      } else {
                        v.pause();
                        setPreviewPlaying(false);
                      }
                    }}
                    className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    {previewPlaying ? (
                      <Pause className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    <span>{previewPlaying ? '일시정지' : '재생'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const v = previewVideoRef.current;
                      if (!v) return;
                      v.currentTime = 0;
                      setPreviewCurrentSec(0);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#111827] border border-slate-700 text-slate-300 font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>처음으로</span>
                  </button>
                </div>
                <span className="font-mono text-cyan-300">
                  {previewCurrentSec.toFixed(1)}s / {(videoMeta?.durationSec || 0).toFixed(1)}s
                </span>
              </div>
            </div>

            <div className="lg:col-span-5 bg-[#0B1120] border border-slate-800 rounded-2xl p-4 space-y-3 text-xs">
              <div className="font-extrabold text-cyan-300">분석 준비 요약</div>
              <div className="space-y-1.5 text-slate-300">
                <div>
                  • 파일명: <strong className="text-white break-all">{videoMeta?.name}</strong>
                </div>
                <div>
                  • 용량 / 길이:{' '}
                  <strong className="text-white">
                    {videoMeta?.sizeMb} MB · {(videoMeta?.durationSec || 0).toFixed(1)}초
                  </strong>
                </div>
                <div>
                  • 해상도:{' '}
                  <strong className="text-white">
                    {videoMeta?.width || '-'} × {videoMeta?.height || '-'}
                  </strong>
                </div>
                <div>
                  • 선택 종목 / 동작:{' '}
                  <strong className="text-cyan-300">
                    {selectedSport?.id === 'other' && customSportName.trim()
                      ? customSportName.trim()
                      : selectedSport?.name}{' '}
                    · {selectedExercise}
                  </strong>
                </div>
              </div>

              {modelStatusText && (
                <div className="p-2.5 rounded-lg bg-[#111827] border border-slate-800 text-[11px] text-slate-300">
                  {modelStatusText}
                </div>
              )}

              {analyzing && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[11px] font-bold text-cyan-300">
                    <span>실제 관절 좌표 추출 및 분석 진행 중...</span>
                    <span>{progressPct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-blue-500 to-cyan-400 transition-all"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="pt-1 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!videoFile || !videoMeta?.durationSec || analyzing}
                  onClick={handleStartHybridAnalysis}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 disabled:opacity-40 text-white font-extrabold inline-flex items-center justify-center gap-1.5 shadow-lg cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{analyzing ? 'AI 분석 실행 중...' : 'AI 관절·동작 분석 시작'}</span>
                </button>
                {analyzing && (
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    className="px-3 py-2.5 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 font-bold cursor-pointer"
                  >
                    취소
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {analysisError && (
          <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{analysisError}</span>
          </div>
        )}
      </div>

      {/* 3단계: 분석 완료 시 영상 오버레이 & AI 피드백 결과 */}
      {mergedResult && kinematicsResult && (
        <VideoOverlayAnalyzer
          videoUrl={videoUrl}
          videoMeta={videoMeta}
          mergedResult={mergedResult}
          kinematics={kinematicsResult}
          mode={mode}
          onSaveTrainingManual={() => onNavigate('training')}
          showToast={showToast}
        />
      )}
    </div>
  );
}

// ============================================================================
// 10. 훈련 탭 [training] — AI 피드백 기반 개선 훈련 자동 저장·관리
// ============================================================================

function TrainingTab({ trainingPlans, onToggleDrill, onAddManualPlan, onDeletePlan }) {
  const [filterSport, setFilterSport] = useState('ALL');
  const [sportInput, setSportInput] = useState('배드민턴');
  const [exerciseInput, setExerciseInput] = useState('');
  const [drillTitleInput, setDrillTitleInput] = useState('');
  const [drillMethodInput, setDrillMethodInput] = useState('');

  const sportOptions = useMemo(() => {
    const set = new Set<string>(trainingPlans.map((p) => String(p.sportName)));
    return ['ALL', ...Array.from(set)];
  }, [trainingPlans]);

  const filteredPlans = useMemo(
    () =>
      filterSport === 'ALL'
        ? trainingPlans
        : trainingPlans.filter((p) => p.sportName === filterSport),
    [trainingPlans, filterSport]
  );

  const handleCreateCustomDrill = (e) => {
    e.preventDefault();
    if (!exerciseInput.trim() || !drillTitleInput.trim()) return;
    onAddManualPlan({
      id: `trn-manual-${Date.now()}`,
      recordedAt: formatKoreanNow(),
      sportId: 'manual',
      sportName: sportInput.trim() || '개인 운동',
      exerciseName: exerciseInput.trim(),
      score: null,
      sourceLabel: '직접 등록 훈련',
      status: 'active',
      avgConfidencePct: null,
      aiFeedbackSummary: '사용자가 직접 등록한 보강 훈련 루틴입니다.',
      drills: [
        {
          id: `d-man-${Date.now()}`,
          title: drillTitleInput.trim(),
          purpose: '개인 동작 보완 및 근지구력 강화',
          method: drillMethodInput.trim() || '정확한 자세를 유지하며 천천히 반복합니다.',
          repsAndSets: '10회 × 3세트',
          difficulty: '중급',
          caution: '통증이 발생하면 즉시 중단하고 휴식하세요.',
          targetMetric: '자세 안정성 유지',
          done: false
        }
      ]
    });
    setExerciseInput('');
    setDrillTitleInput('');
    setDrillMethodInput('');
  };

  return (
    <div className="space-y-5">
      <div className="bg-[#111827] border border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-black text-white">개선 훈련 보관함 (자동 저장 연동)</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            AI 동작 분석 또는 재활 코칭이 완료되면{' '}
            <strong className="text-cyan-300">언제, 어떤 운동의 개선 훈련인지</strong> 기록되어
            자동으로 저장됩니다.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {sportOptions.map((sp) => (
            <button
              key={sp}
              type="button"
              onClick={() => setFilterSport(sp)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                filterSport === sp
                  ? 'bg-blue-600 text-white'
                  : 'bg-[#0B1120] border border-slate-800 text-slate-300'
              }`}
            >
              {sp === 'ALL' ? `전체 (${trainingPlans.length})` : sp}
            </button>
          ))}
        </div>
      </div>

      {/* 직접 개선 훈련 추가 폼 */}
      <form
        onSubmit={handleCreateCustomDrill}
        className="bg-[#111827] border border-slate-800 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs"
      >
        <input
          type="text"
          value={sportInput}
          onChange={(e) => setSportInput(e.target.value)}
          placeholder="종목 (예: 배드민턴)"
          className="px-3 py-2 rounded-xl bg-[#0B1120] border border-slate-700 text-white"
        />
        <input
          type="text"
          value={exerciseInput}
          onChange={(e) => setExerciseInput(e.target.value)}
          placeholder="대상 운동 (예: 점프 스매시)"
          className="px-3 py-2 rounded-xl bg-[#0B1120] border border-slate-700 text-white"
        />
        <input
          type="text"
          value={drillTitleInput}
          onChange={(e) => setDrillTitleInput(e.target.value)}
          placeholder="개선 훈련 이름"
          className="px-3 py-2 rounded-xl bg-[#0B1120] border border-slate-700 text-white"
        />
        <input
          type="text"
          value={drillMethodInput}
          onChange={(e) => setDrillMethodInput(e.target.value)}
          placeholder="수행 방법 메모"
          className="px-3 py-2 rounded-xl bg-[#0B1120] border border-slate-700 text-white"
        />
        <button
          type="submit"
          className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold cursor-pointer"
        >
          + 훈련 직접 추가
        </button>
      </form>

      {/* 저장된 훈련 카드 리스트 */}
      <div className="space-y-4">
        {filteredPlans.map((plan) => {
          const doneCount = (plan.drills || []).filter((d) => d.done).length;
          const totalCount = (plan.drills || []).length;
          return (
            <div
              key={plan.id}
              className="bg-[#111827] border border-slate-800 rounded-2xl p-5 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-blue-600/25 border border-blue-400/40 text-blue-200 text-[11px] font-extrabold">
                      {plan.sportName}
                    </span>
                    <span className="text-sm font-black text-white">{plan.exerciseName}</span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-800 text-cyan-300 text-[10px] font-bold">
                      {plan.sourceLabel || 'AI 자동 생성'}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-400">
                    저장 일시: <strong className="text-slate-200">{plan.recordedAt}</strong> · 완료{' '}
                    {doneCount}/{totalCount}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDeletePlan(plan.id)}
                  className="p-2 rounded-lg bg-[#0B1120] border border-slate-800 text-slate-400 hover:text-rose-400 cursor-pointer"
                  title="훈련 삭제"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 rounded-xl bg-[#0B1120] border border-amber-500/25 text-xs text-slate-200 leading-relaxed">
                <strong className="text-amber-300">AI 분석 피드백 근거: </strong>
                {plan.aiFeedbackSummary}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {(plan.drills || []).map((drill) => (
                  <div
                    key={drill.id}
                    onClick={() => onToggleDrill(plan.id, drill.id)}
                    className={`p-4 rounded-xl border transition cursor-pointer space-y-2 ${
                      drill.done
                        ? 'bg-emerald-500/10 border-emerald-500/40'
                        : 'bg-[#0B1120] border-slate-800 hover:border-cyan-500/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-5 h-5 rounded-md flex items-center justify-center border text-xs font-black ${
                            drill.done
                              ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                              : 'border-slate-600 text-transparent'
                          }`}
                        >
                          ✓
                        </span>
                        <span
                          className={`text-xs font-extrabold ${
                            drill.done ? 'line-through text-slate-400' : 'text-white'
                          }`}
                        >
                          {drill.title}
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-slate-800 text-[10px] font-bold text-cyan-300 shrink-0">
                        {drill.difficulty}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300">
                      <strong>목적:</strong> {drill.purpose}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      <strong>수행 방법:</strong> {drill.method}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] font-mono text-cyan-300">
                      <span>{drill.repsAndSets}</span>
                      <span>목표: {drill.targetMetric}</span>
                    </div>
                    {drill.caution && (
                      <p className="text-[10px] text-amber-300/90">주의: {drill.caution}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================================
// 10-1. 재활 운동 코칭 탭 [rehab] — 실시간 카메라·영상 자세 검증 + 향후 진행 방향 코칭
// ============================================================================

function RehabCoachingTab({ mode, onSaveAnalysisAndTraining, onNavigate, showToast }) {
  const [selectedPartId, setSelectedPartId] = useState('knee');
  const partExercises = useMemo(
    () => REHAB_EXERCISE_CATALOG.filter((ex) => ex.partId === selectedPartId),
    [selectedPartId]
  );
  const [selectedExerciseId, setSelectedExerciseId] = useState(REHAB_EXERCISE_CATALOG[0].id);
  const selectedExercise = useMemo(
    () =>
      REHAB_EXERCISE_CATALOG.find((ex) => ex.id === selectedExerciseId) ||
      partExercises[0] ||
      REHAB_EXERCISE_CATALOG[0],
    [selectedExerciseId, partExercises]
  );

  const [currentStageIdx, setCurrentStageIdx] = useState(0);
  const [rehabGoalNote, setRehabGoalNote] = useState(
    '통증 없는 가동범위 확보 후 좌우 대칭 지지력 회복'
  );
  const [discomfortLevel, setDiscomfortLevel] = useState(2);

  const liveVideoRef = useRef(null);
  const liveCanvasRef = useRef(null);
  const rafRef = useRef(null);
  const landmarkerRef = useRef(null);
  const lastTsRef = useRef(0);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [modelBadge, setModelBadge] = useState(
    activeDelegateLabel
      ? `MediaPipe Pose Landmarker (${activeDelegateLabel})`
      : 'MediaPipe Pose Landmarker (GPU → CPU 자동)'
  );

  const [liveEval, setLiveEval] = useState(() =>
    evaluateRehabFrame(null, REHAB_EXERCISE_CATALOG[0])
  );
  const [sessionStats, setSessionStats] = useState({
    evaluatedFrames: 0,
    goodFrames: 0,
    angles: [],
    symDiffs: [],
    trunkTilts: [],
    recentCorrections: []
  });

  const rehabFileRef = useRef(null);
  const rehabUploadVideoRef = useRef(null);
  const [uploadedVideoUrl, setUploadedVideoUrl] = useState('');
  const [uploadedVideoName, setUploadedVideoName] = useState('');
  const [checkingUpload, setCheckingUpload] = useState(false);

  const handlePartChange = (nextPartId) => {
    setSelectedPartId(nextPartId);
    const first = REHAB_EXERCISE_CATALOG.find((ex) => ex.partId === nextPartId);
    if (first) {
      setSelectedExerciseId(first.id);
      setCurrentStageIdx(0);
      setLiveEval(evaluateRehabFrame(null, first));
    }
  };

  const handleExerciseChange = (nextExId) => {
    setSelectedExerciseId(nextExId);
    setCurrentStageIdx(0);
    const found = REHAB_EXERCISE_CATALOG.find((ex) => ex.id === nextExId);
    if (found) {
      setLiveEval(evaluateRehabFrame(null, found));
    }
  };

  const stopRehabCamera = useCallback(() => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (liveVideoRef.current?.srcObject) {
      liveVideoRef.current.srcObject.getTracks().forEach((t) => t.stop());
      liveVideoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopRehabCamera();
      if (uploadedVideoUrl) URL.revokeObjectURL(uploadedVideoUrl);
    };
  }, [stopRehabCamera, uploadedVideoUrl]);

  const drawLiveRehabOverlay = useCallback(
    (poseLandmarks) => {
      const canvas = liveCanvasRef.current;
      const video = liveVideoRef.current;
      if (!canvas || !video) return null;

      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      if (
        canvas.width !== Math.round(rect.width * dpr) ||
        canvas.height !== Math.round(rect.height * dpr)
      ) {
        canvas.width = Math.max(1, Math.round(rect.width * dpr));
        canvas.height = Math.max(1, Math.round(rect.height * dpr));
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, rect.width, rect.height);

      if (!poseLandmarks || poseLandmarks.length < 29) {
        ctx.restore();
        return null;
      }

      const vw = video.videoWidth || 16;
      const vh = video.videoHeight || 9;
      const videoRatio = vw / vh;
      const boxRatio = rect.width / Math.max(1, rect.height);
      let drawW = rect.width;
      let drawH = rect.height;
      let offsetX = 0;
      let offsetY = 0;
      if (boxRatio > videoRatio) {
        drawH = rect.height;
        drawW = drawH * videoRatio;
        offsetX = (rect.width - drawW) / 2;
      } else {
        drawW = rect.width;
        drawH = drawW / videoRatio;
        offsetY = (rect.height - drawH) / 2;
      }

      const joints: Record<string, SportiqJoint | null> = {};
      Object.entries(MEDIAPIPE_LANDMARK_MAP).forEach(([key, idx]) => {
        const lm = poseLandmarks[idx];
        const vis =
          typeof lm?.visibility === 'number'
            ? lm.visibility
            : typeof lm?.presence === 'number'
            ? lm.presence
            : 0;
        if (!lm || vis < 0.55 || lm.x < 0.01 || lm.x > 0.99 || lm.y < 0.01 || lm.y > 0.99) {
          joints[key] = null;
        } else {
          joints[key] = {
            x: lm.x,
            y: lm.y,
            z: lm.z || 0,
            confidence: vis,
            occluded: false
          };
        }
      });

      const corePts = [joints.lShoulder, joints.rShoulder, joints.lHip, joints.rHip].filter(
        (point): point is SportiqJoint => point !== null
      );
      if (corePts.length >= 2) {
        joints.bodyCenter = {
          x: corePts.reduce((s, p) => s + p.x, 0) / corePts.length,
          y: corePts.reduce((s, p) => s + p.y, 0) / corePts.length,
          z: 0,
          occluded: false
        };
      }

      const evalOut = evaluateRehabFrame(joints, selectedExercise);
      const strokeMain =
        evalOut.status === 'GOOD'
          ? '#34D399'
          : evalOut.status === 'ADJUST'
          ? '#FBBF24'
          : '#38BDF8';

      const toPx = (pt) => ({ x: offsetX + pt.x * drawW, y: offsetY + pt.y * drawH });

      SKELETON_EDGES.forEach(([aKey, bKey]) => {
        const a = joints[aKey];
        const b = joints[bKey];
        if (!a || !b) return;
        const pa = toPx(a);
        const pb = toPx(b);
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.strokeStyle = strokeMain;
        ctx.lineWidth = 3;
        ctx.stroke();
      });

      Object.values(joints).forEach((pt) => {
        if (!pt) return;
        const p = toPx(pt);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = '#F8FAFC';
        ctx.strokeStyle = strokeMain;
        ctx.lineWidth = 2;
        ctx.fill();
        ctx.stroke();
      });

      ctx.restore();
      return evalOut;
    },
    [selectedExercise]
  );

  useEffect(() => {
    if (!cameraActive) return undefined;
    let active = true;

    const tick = () => {
      if (!active) return;
      const video = liveVideoRef.current;
      const landmarker = landmarkerRef.current;
      if (video && landmarker && video.readyState >= 2) {
        const now = performance.now();
        if (now - lastTsRef.current >= 90) {
          lastTsRef.current = now;
          try {
            const res = landmarker.detectForVideo(video, now);
            const lm = res?.landmarks?.[0] || null;
            const evalOut = drawLiveRehabOverlay(lm);
            if (evalOut) {
              setLiveEval(evalOut);
              if (evalOut.status !== 'UNAVAILABLE') {
                setSessionStats((prev) => {
                  const nextCorrections =
                    evalOut.status === 'ADJUST' &&
                    !prev.recentCorrections.includes(evalOut.cue)
                      ? [evalOut.cue, ...prev.recentCorrections].slice(0, 3)
                      : prev.recentCorrections;
                  return {
                    evaluatedFrames: prev.evaluatedFrames + 1,
                    goodFrames: prev.goodFrames + (evalOut.isCorrect ? 1 : 0),
                    angles:
                      evalOut.primaryAngle !== null
                        ? [...prev.angles.slice(-59), evalOut.primaryAngle]
                        : prev.angles,
                    symDiffs:
                      evalOut.symDiff !== null
                        ? [...prev.symDiffs.slice(-59), evalOut.symDiff]
                        : prev.symDiffs,
                    trunkTilts:
                      evalOut.trunkTilt !== null
                        ? [...prev.trunkTilts.slice(-59), evalOut.trunkTilt]
                        : prev.trunkTilts,
                    recentCorrections: nextCorrections
                  };
                });
              }
            }
          } catch {
            // frame skip
          }
        }
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      active = false;
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, [cameraActive, drawLiveRehabOverlay]);

  const handleStartRehabCamera = async () => {
    setCameraError('');
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error(
          '현재 브라우저 환경에서는 실시간 카메라(getUserMedia)를 지원하지 않습니다.'
        );
      }
      const { landmarker, delegate } = await loadMediaPipePoseLandmarker((st) => {
        if (st?.message) setModelBadge(st.message);
      });
      landmarkerRef.current = landmarker;
      setModelBadge(`MediaPipe Pose Landmarker (${delegate})`);

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });
      if (liveVideoRef.current) {
        liveVideoRef.current.srcObject = stream;
        await liveVideoRef.current.play();
      }
      setSessionStats({
        evaluatedFrames: 0,
        goodFrames: 0,
        angles: [],
        symDiffs: [],
        trunkTilts: [],
        recentCorrections: []
      });
      setCameraActive(true);
      showToast('재활 자세 실시간 AI 코칭 카메라가 연결되었습니다.', 'success');
    } catch (err) {
      stopRehabCamera();
      setCameraError(
        err?.message ||
          '카메라를 연결할 수 없습니다. 브라우저 권한을 허용하거나 아래 재활 영상 파일 점검을 이용해 주세요.'
      );
    }
  };

  const handleRehabVideoFile = (file) => {
    if (!file) return;
    if (uploadedVideoUrl) URL.revokeObjectURL(uploadedVideoUrl);
    setUploadedVideoUrl(URL.createObjectURL(file));
    setUploadedVideoName(file.name);
  };

  const handleAnalyzeUploadedRehabVideo = async () => {
    if (!rehabUploadVideoRef.current || !uploadedVideoUrl) return;
    setCheckingUpload(true);
    setCameraError('');
    try {
      const poseRes = await runPoseEngineOnVideo({
        videoEl: rehabUploadVideoRef.current,
        videoId: `rehab-${Date.now()}`,
        frameStride: mode === 'expert' ? 2 : 3,
        minConfidence: 0.55,
        onModelStatus: (st) => {
          if (st?.message) setModelBadge(st.message);
        }
      });

      let evalCount = 0;
      let goodCount = 0;
      const angles = [];
      const symDiffs = [];
      const trunkTilts = [];
      const corrections = new Set<string>();
      let lastEval = evaluateRehabFrame(null, selectedExercise);

      poseRes.frames.forEach((f) => {
        const ev = evaluateRehabFrame(f.joints, selectedExercise);
        if (ev.status !== 'UNAVAILABLE') {
          evalCount += 1;
          if (ev.isCorrect) goodCount += 1;
          if (ev.primaryAngle !== null) angles.push(ev.primaryAngle);
          if (ev.symDiff !== null) symDiffs.push(ev.symDiff);
          if (ev.trunkTilt !== null) trunkTilts.push(ev.trunkTilt);
          if (ev.status === 'ADJUST') corrections.add(ev.cue);
          lastEval = ev;
        }
      });

      setLiveEval(lastEval);
      setSessionStats({
        evaluatedFrames: evalCount,
        goodFrames: goodCount,
        angles,
        symDiffs,
        trunkTilts,
        recentCorrections: Array.from(corrections).slice(0, 3)
      });
      showToast('업로드한 재활 운동 영상의 자세 정확도 분석이 완료되었습니다!', 'success');
    } catch (err) {
      setCameraError(err?.message || '재활 영상 분석 중 오류가 발생했습니다.');
    } finally {
      setCheckingUpload(false);
    }
  };

  const summaryMetrics = useMemo(() => {
    const accuracyPct =
      sessionStats.evaluatedFrames > 0
        ? Math.round((sessionStats.goodFrames / sessionStats.evaluatedFrames) * 100)
        : null;
    const avgAngle = sessionStats.angles.length
      ? Math.round(
          sessionStats.angles.reduce((a, b) => a + b, 0) / sessionStats.angles.length
        )
      : null;
    const avgSym = sessionStats.symDiffs.length
      ? Number(
          (
            sessionStats.symDiffs.reduce((a, b) => a + b, 0) /
            sessionStats.symDiffs.length
          ).toFixed(1)
        )
      : null;
    const avgTrunk = sessionStats.trunkTilts.length
      ? Number(
          (
            sessionStats.trunkTilts.reduce((a, b) => a + b, 0) /
            sessionStats.trunkTilts.length
          ).toFixed(1)
        )
      : null;

    let directionTitle =
      '카메라 연결 또는 재활 영상을 분석하면 맞춤형 진행 방향을 판정합니다.';
    let directionDetail =
      '현재 선택한 단계의 목표 가동범위와 좌우 대칭 기준을 충족하는지 실시간 관절 좌표로 확인합니다.';
    let readyForNextStage = false;

    if (accuracyPct !== null) {
      if (discomfortLevel >= 6) {
        directionTitle = '방향 권고: 가동범위 축소 및 1단계 정적 안정화 유지';
        directionDetail = `현재 불편감 지수가 ${discomfortLevel}/10으로 높습니다. 다음 단계로 넘어가기보다 무통증 범위(${selectedExercise.safeAngleMin}°~${selectedExercise.safeAngleMax}°) 내에서 부하를 낮춰 안정성을 먼저 확보하세요.`;
      } else if (
        accuracyPct >= 80 &&
        (avgSym === null || avgSym <= selectedExercise.maxSymmetryDiffDeg)
      ) {
        readyForNextStage = true;
        const nextStage = selectedExercise.phases[Math.min(2, currentStageIdx + 1)];
        directionTitle =
          currentStageIdx < 2
            ? `방향 권고: 현재 자세 정확도 ${accuracyPct}% 달성 → '${nextStage.stage}'로 단계 상향 가능`
            : `방향 권고: 최종 재활 단계 자세 안정화 완료 (${accuracyPct}%) → 종목 기초 훈련 병행 가능`;
        directionDetail = nextStage.summary;
      } else {
        directionTitle = `방향 권고: 현재 단계('${selectedExercise.phases[currentStageIdx].stage}') 자세 교정 집중`;
        directionDetail =
          sessionStats.recentCorrections[0] ||
          `자세 정확도(${accuracyPct}%)를 80% 이상으로 끌어올린 뒤 다음 단계로 진행하는 것이 안전합니다.`;
      }
    }

    return {
      accuracyPct,
      avgAngle,
      avgSym,
      avgTrunk,
      directionTitle,
      directionDetail,
      readyForNextStage
    };
  }, [sessionStats, discomfortLevel, selectedExercise, currentStageIdx]);

  const handleSaveRehabToTraining = () => {
    const recordedAt = formatKoreanNow();
    const currentPhase = selectedExercise.phases[currentStageIdx];
    const nextPhase = selectedExercise.phases[Math.min(2, currentStageIdx + 1)];
    const score = summaryMetrics.accuracyPct ?? 82;

    const feedbackText = `${summaryMetrics.directionTitle}. ${summaryMetrics.directionDetail}${
      summaryMetrics.avgAngle !== null
        ? ` (실측 평균 각도 ${summaryMetrics.avgAngle}°, 좌우 편차 ${
            summaryMetrics.avgSym ?? '측정 불가'
          }°)`
        : ''
    }`;

    const plan = {
      id: `trn-rehab-${Date.now()}`,
      recordedAt,
      sportId: 'rehab',
      sportName: `재활 · ${selectedExercise.partLabel.split('·')[0].trim()}`,
      exerciseName: selectedExercise.name,
      score,
      sourceLabel: '재활 운동 AI 코칭',
      status: 'active',
      avgConfidencePct: 90,
      aiFeedbackSummary: feedbackText,
      drills: [
        {
          id: `d-rehab-1-${Date.now()}`,
          title: `[현재 교정] ${selectedExercise.name} (${currentPhase.stage})`,
          purpose: selectedExercise.purpose,
          method: currentPhase.summary,
          repsAndSets: '10회 × 3세트 (통증 없는 범위)',
          difficulty: '초급',
          caution:
            sessionStats.recentCorrections[0] ||
            '날카로운 통증이나 관절 잠김 현상이 느껴지면 즉시 동작을 멈추세요.',
          targetMetric: `목표 각도 ${selectedExercise.safeAngleMin}°~${selectedExercise.safeAngleMax}° · 좌우 편차 ${selectedExercise.maxSymmetryDiffDeg}° 이하`,
          done: false
        },
        {
          id: `d-rehab-2-${Date.now()}`,
          title: `[다음 진행 방향] ${nextPhase.stage}`,
          purpose: '현재 자세 정확도 달성 후 이어갈 다음 재활 단계',
          method: `${nextPhase.summary} (진입 조건: ${currentPhase.advancementCriteria})`,
          repsAndSets: '8~12회 × 3세트',
          difficulty: '중급',
          caution: '불편감 지수 3 이하를 유지하며 점진적으로 진행하세요.',
          targetMetric: currentPhase.advancementCriteria,
          done: false
        }
      ]
    };

    onSaveAnalysisAndTraining(
      {
        id: `ana-rehab-${Date.now()}`,
        title: `[재활 코칭] ${selectedExercise.name}`,
        sportId: 'rehab',
        sport: '재활 운동',
        exercise: selectedExercise.name,
        score,
        date: recordedAt,
        shoulderAngle: summaryMetrics.avgAngle,
        kneeDeviationDeg: summaryMetrics.avgSym,
        trunkTiltDeg: summaryMetrics.avgTrunk,
        avgConfidencePct: 90,
        summary: feedbackText
      },
      plan
    );

    showToast('재활 자세 진단과 다음 단계 훈련 로드맵이 훈련 탭에 저장되었습니다!', 'success');
    onNavigate('training');
  };

  return (
    <div className="space-y-5">
      {/* 상단 헤더 */}
      <div className="bg-[#111827] border border-slate-800 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[11px] font-extrabold">
            <HeartPulse className="w-3.5 h-3.5" />
            <span>REAL-TIME AI REHAB &amp; PROGRESSION COACHING</span>
          </div>
          <h2 className="text-lg sm:text-xl font-black text-white">
            재활 운동 자세 검증 &amp; 향후 진행 방향 AI 코칭
          </h2>
          <p className="text-xs text-slate-400">
            실시간 카메라(또는 재활 영상)로 수행하려는 동작의{' '}
            <strong className="text-slate-200">가동범위·좌우 대칭·상체 정렬이 올바른지</strong>{' '}
            즉시 판정하고, 다음 재활 단계로 어떻게 나아갈지 구체적인 방향을 코칭합니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!cameraActive ? (
            <button
              type="button"
              onClick={handleStartRehabCamera}
              className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Video className="w-4 h-4" />
              <span>실시간 카메라 자세 코칭 시작</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={stopRehabCamera}
              className="px-4 py-2.5 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 text-xs font-extrabold cursor-pointer"
            >
              카메라 중지
            </button>
          )}

          <button
            type="button"
            onClick={handleSaveRehabToTraining}
            className="px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <GraduationCap className="w-4 h-4" />
            <span>재활 방향 &amp; 훈련 저장</span>
          </button>
        </div>
      </div>

      {/* 1. 재활 부위 · 수행할 재활 운동 · 목표 설정 */}
      <div className="bg-[#111827] border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-300">1. 재활 부위 선택</label>
            <select
              value={selectedPartId}
              onChange={(e) => handlePartChange(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#0B1120] border border-slate-700 text-xs text-white"
            >
              <option value="knee">무릎 · 슬관절 안정화</option>
              <option value="shoulder">어깨 · 회전근개 / 견갑 안정화</option>
              <option value="ankle">발목 · 염좌 회복 &amp; 균형</option>
              <option value="core">허리 · 코어 중립 안정화</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-300">2. 수행할 재활 운동 선택</label>
            <select
              value={selectedExercise.id}
              onChange={(e) => handleExerciseChange(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#0B1120] border border-cyan-500/40 text-xs text-white"
            >
              {partExercises.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-bold">
              <span className="text-slate-300">3. 운동 전후 불편감 지수</span>
              <span className="text-cyan-300">{discomfortLevel} / 10</span>
            </div>
            <input
              type="range"
              min="0"
              max="10"
              value={discomfortLevel}
              onChange={(e) => setDiscomfortLevel(Number(e.target.value))}
              className="w-full accent-cyan-400"
            />
            <div className="text-[10px] text-slate-400">
              AI가 현재 단계 유지 또는 다음 단계 상향 속도를 조절하는 기준으로 활용합니다.
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 bg-[#0B1120] border border-slate-800 rounded-xl p-3.5 text-xs">
          <div className="md:col-span-7 space-y-1">
            <div className="font-extrabold text-cyan-300">
              선택한 운동 기준: {selectedExercise.name}
            </div>
            <p className="text-slate-300">목적: {selectedExercise.purpose}</p>
            <p className="text-[11px] text-slate-400">
              촬영 위치: {selectedExercise.shootingGuide}
            </p>
          </div>
          <div className="md:col-span-5 border-t md:border-t-0 md:border-l border-slate-800 pt-2 md:pt-0 md:pl-3 space-y-1">
            <div className="text-[11px] font-extrabold text-emerald-300">
              AI 올바른 자세 판정 기준
            </div>
            <div className="text-[11px] text-slate-300">
              • 목표 각도 범위:{' '}
              <strong>
                {selectedExercise.safeAngleMin}° ~ {selectedExercise.safeAngleMax}°
              </strong>
            </div>
            <div className="text-[11px] text-slate-300">
              • 좌우 대칭 편차 허용: <strong>{selectedExercise.maxSymmetryDiffDeg}° 이하</strong> ·
              상체 기울기: <strong>{selectedExercise.maxTrunkTiltDeg}° 이하</strong>
            </div>
          </div>
        </div>
      </div>

      {cameraError && (
        <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 font-bold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{cameraError}</span>
        </div>
      )}

      {/* 2. 실시간 카메라 자세 검증 뷰 + 실시간 판정 대시보드 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-[#111827] border border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-extrabold text-white">실시간 재활 자세 추적 모니터</span>
            <span className="px-2.5 py-0.5 rounded-full bg-[#0B1120] border border-slate-700 text-[10px] font-bold text-cyan-300">
              {modelBadge}
            </span>
          </div>

          <div className="relative aspect-video w-full bg-black rounded-2xl overflow-hidden border border-slate-800 flex items-center justify-center">
            <video
              ref={liveVideoRef}
              playsInline
              muted
              className={`w-full h-full object-contain ${cameraActive ? 'block' : 'hidden'}`}
            />
            <canvas
              ref={liveCanvasRef}
              className={`absolute inset-0 w-full h-full pointer-events-none ${
                cameraActive ? 'block' : 'hidden'
              }`}
            />

            {!cameraActive && (
              <div className="text-center p-6 space-y-2.5 max-w-md">
                <Activity className="w-10 h-10 text-cyan-400 mx-auto" />
                <div className="text-sm font-extrabold text-white">
                  카메라를 연결해 재활 동작이 올바른지 실시간 확인하세요
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  초록색 스켈레톤은 올바른 각도·정렬 상태, 노란색 스켈레톤은 즉시 교정이 필요한
                  구간을 실시간으로 표시합니다.
                </p>
                <div className="pt-1 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleStartRehabCamera}
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold cursor-pointer"
                  >
                    실시간 카메라 켜기
                  </button>
                  <button
                    type="button"
                    onClick={() => rehabFileRef.current?.click()}
                    className="px-3.5 py-2 rounded-xl bg-[#0B1120] border border-slate-700 text-xs font-bold text-cyan-300 cursor-pointer"
                  >
                    촬영한 재활 영상 점검
                  </button>
                </div>
              </div>
            )}

            {cameraActive && (
              <div
                className={`absolute top-3 left-3 right-3 px-3.5 py-2 rounded-xl border backdrop-blur-md flex items-center justify-between gap-2 text-xs font-extrabold ${
                  liveEval.status === 'GOOD'
                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                    : liveEval.status === 'ADJUST'
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                    : 'bg-slate-900/80 border-slate-700 text-slate-300'
                }`}
              >
                <span>{liveEval.headline}</span>
                <span>
                  {liveEval.primaryAngle !== null ? `${liveEval.primaryAngle}°` : '측정 대기'}
                </span>
              </div>
            )}
          </div>

          <div
            className={`p-3.5 rounded-xl border text-xs leading-relaxed ${
              liveEval.status === 'GOOD'
                ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
                : liveEval.status === 'ADJUST'
                ? 'bg-amber-500/10 border-amber-500/35 text-amber-200'
                : 'bg-[#0B1120] border-slate-800 text-slate-300'
            }`}
          >
            <div className="font-extrabold mb-0.5">{liveEval.headline}</div>
            <div>{liveEval.cue}</div>
          </div>

          <div className="bg-[#0B1120] border border-slate-800 rounded-xl p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-300">
                카메라 대신 촬영해 둔 재활 운동 영상으로 점검하기
              </span>
              <input
                ref={rehabFileRef}
                type="file"
                accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm"
                onChange={(e) => handleRehabVideoFile(e.target.files?.[0])}
                className="hidden"
              />
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => rehabFileRef.current?.click()}
                  className="px-2.5 py-1 rounded-lg bg-[#111827] border border-slate-700 text-[11px] font-bold text-slate-200 cursor-pointer"
                >
                  {uploadedVideoName ? '영상 변경' : '영상 파일 선택'}
                </button>
                {uploadedVideoUrl && (
                  <button
                    type="button"
                    disabled={checkingUpload}
                    onClick={handleAnalyzeUploadedRehabVideo}
                    className="px-3 py-1 rounded-lg bg-cyan-500 text-slate-950 text-[11px] font-extrabold cursor-pointer disabled:opacity-40"
                  >
                    {checkingUpload ? '분석 중...' : '재활 자세 판정 실행'}
                  </button>
                )}
              </div>
            </div>
            {uploadedVideoUrl && (
              <video
                ref={rehabUploadVideoRef}
                src={uploadedVideoUrl}
                controls
                playsInline
                preload="metadata"
                className="w-full max-h-48 rounded-lg bg-black object-contain"
              />
            )}
          </div>
        </div>

        {/* 우측: 실시간 측정 수치 + 앞으로 어떤 방향으로 진행할지 AI 로드맵 */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-[#111827] border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-cyan-300">
                실시간·누적 재활 자세 실측 지표
              </span>
              <span className="text-[11px] text-slate-400">
                유효 분석 {sessionStats.evaluatedFrames}프레임
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-xl bg-[#0B1120] border border-slate-800">
                <div className="text-[11px] text-slate-400">올바른 자세 비율</div>
                <div className="text-lg font-black text-emerald-400 mt-0.5">
                  {summaryMetrics.accuracyPct !== null
                    ? `${summaryMetrics.accuracyPct}%`
                    : '미측정'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#0B1120] border border-slate-800">
                <div className="text-[11px] text-slate-400">{liveEval.primaryLabel}</div>
                <div className="text-lg font-black text-cyan-300 mt-0.5">
                  {liveEval.primaryAngle !== null
                    ? `${liveEval.primaryAngle}°`
                    : summaryMetrics.avgAngle !== null
                    ? `${summaryMetrics.avgAngle}°`
                    : '미측정'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#0B1120] border border-slate-800">
                <div className="text-[11px] text-slate-400">좌우 대칭 편차</div>
                <div className="text-sm font-black text-white mt-0.5">
                  {summaryMetrics.avgSym !== null
                    ? `${summaryMetrics.avgSym}° (기준 ≤${selectedExercise.maxSymmetryDiffDeg}°)`
                    : '미측정'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#0B1120] border border-slate-800">
                <div className="text-[11px] text-slate-400">상체 중심 기울기</div>
                <div className="text-sm font-black text-white mt-0.5">
                  {summaryMetrics.avgTrunk !== null
                    ? `${summaryMetrics.avgTrunk}° (기준 ≤${selectedExercise.maxTrunkTiltDeg}°)`
                    : '미측정'}
                </div>
              </div>
            </div>

            {sessionStats.recentCorrections.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-1 text-[11px]">
                <div className="font-extrabold text-amber-300">방금 감지된 주요 교정 포인트</div>
                {sessionStats.recentCorrections.map((c, idx) => (
                  <div key={idx} className="text-slate-200">
                    • {c}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-[#111827] border border-cyan-500/35 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-cyan-300 inline-flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" />
                <span>앞으로의 AI 재활 진행 방향 코칭</span>
              </span>
            </div>

            <div
              className={`p-3 rounded-xl border text-xs space-y-1 ${
                summaryMetrics.readyForNextStage
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                  : 'bg-[#0B1120] border-slate-800 text-slate-200'
              }`}
            >
              <div className="font-extrabold">{summaryMetrics.directionTitle}</div>
              <p className="text-[11px] leading-relaxed opacity-95">
                {summaryMetrics.directionDetail}
              </p>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-extrabold text-slate-300">
                단계별 재활 로드맵 (현재 단계 선택 가능)
              </div>
              {selectedExercise.phases.map((ph, idx) => {
                const isCurrent = idx === currentStageIdx;
                return (
                  <button
                    key={ph.stage}
                    type="button"
                    onClick={() => setCurrentStageIdx(idx)}
                    className={`w-full text-left p-3 rounded-xl border transition cursor-pointer space-y-1 ${
                      isCurrent
                        ? 'bg-blue-600/15 border-cyan-400/50'
                        : 'bg-[#0B1120] border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-extrabold ${
                          isCurrent ? 'text-cyan-300' : 'text-slate-300'
                        }`}
                      >
                        {ph.stage}
                      </span>
                      {isCurrent && (
                        <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 text-[10px] font-extrabold">
                          현재 진행 단계
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">{ph.summary}</p>
                    <p className="text-[10px] text-emerald-400 font-semibold">
                      다음 단계 조건: {ph.advancementCriteria}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-400">나의 재활 목표 메모</label>
              <input
                type="text"
                value={rehabGoalNote}
                onChange={(e) => setRehabGoalNote(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#0B1120] border border-slate-700 text-xs text-white"
              />
            </div>

            <p className="text-[10px] text-slate-400 leading-relaxed">
              ※ 본 기능은 재활 운동 자세의 가동범위·대칭성 정렬과 점진적 운동 방향을 안내하는 AI
              코칭 도구이며, 의료적 진단이나 처방을 대체하지 않습니다.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 11. 보조 모듈: 라이브 웹캠 코칭, 웨어러블 Web Bluetooth, 분석 기록 & 비교,
//     운동 통계, AI 추천, 종목 관리, 설정 & 로컬 서버 배포 센터
// ============================================================================

function SecondaryModules({
  activeTab,
  analyses,
  trainingPlans,
  allSports,
  onAddCustomSport,
  onDeleteCustomSport,
  serverConfig,
  onUpdateServerConfig,
  onNavigate,
  showToast
}) {
  const liveVideoRef = useRef(null);
  const liveCanvasRef = useRef(null);
  const liveRafRef = useRef(null);
  const liveLandmarkerRef = useRef(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [liveConfidencePct, setLiveConfidencePct] = useState(0);
  const [livePostureCue, setLivePostureCue] = useState(
    '카메라를 연결하면 실시간 자세 안내가 시작됩니다.'
  );

  const [bleStatus, setBleStatus] = useState('미연결');
  const [bleDeviceName, setBleDeviceName] = useState('');
  const [heartRateBpm, setHeartRateBpm] = useState(null);

  const [prevRecId, setPrevRecId] = useState(analyses[1]?.id || analyses[0]?.id || '');
  const [currRecId, setCurrRecId] = useState(analyses[0]?.id || '');
  const [comparePlaying, setComparePlaying] = useState(false);
  const [compareProgress, setCompareProgress] = useState(50);

  const [localDiag, setLocalDiag] = useState(null);
  const [idbItems, setIdbItems] = useState([]);
  const [selectedServerFileIdx, setSelectedServerFileIdx] = useState(0);

  const [newSportName, setNewSportName] = useState('');
  const [newSportExercise, setNewSportExercise] = useState('');

  useEffect(() => {
    if (!comparePlaying) return undefined;
    const t = setInterval(() => {
      setCompareProgress((p) => (p >= 100 ? 0 : p + 5));
    }, 250);
    return () => clearInterval(t);
  }, [comparePlaying]);

  useEffect(() => {
    if (activeTab === 'settings') {
      hybridAnalysisDb.listResults().then(setIdbItems);
    }
  }, [activeTab]);

  useEffect(() => {
    return () => {
      if (liveRafRef.current) window.cancelAnimationFrame(liveRafRef.current);
      if (liveVideoRef.current?.srcObject) {
        liveVideoRef.current.srcObject.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  useEffect(() => {
    if (!cameraActive || activeTab !== 'live') return undefined;
    let active = true;
    let lastTs = 0;

    const loop = () => {
      if (!active) return;
      const video = liveVideoRef.current;
      const canvas = liveCanvasRef.current;
      const landmarker = liveLandmarkerRef.current;
      if (video && canvas && landmarker && video.readyState >= 2) {
        const now = performance.now();
        if (now - lastTs >= 90) {
          lastTs = now;
          try {
            const res = landmarker.detectForVideo(video, now);
            const lm = res?.landmarks?.[0] || null;
            const rect = canvas.getBoundingClientRect();
            const dpr = window.devicePixelRatio || 1;
            canvas.width = Math.max(1, Math.round(rect.width * dpr));
            canvas.height = Math.max(1, Math.round(rect.height * dpr));
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.save();
              ctx.scale(dpr, dpr);
              ctx.clearRect(0, 0, rect.width, rect.height);
              if (lm && lm.length >= 29) {
                const vw = video.videoWidth || 16;
                const vh = video.videoHeight || 9;
                const vr = vw / vh;
                const br = rect.width / Math.max(1, rect.height);
                const drawW = br > vr ? rect.height * vr : rect.width;
                const drawH = br > vr ? rect.height : rect.width / vr;
                const ox = (rect.width - drawW) / 2;
                const oy = (rect.height - drawH) / 2;

                const pts: Record<string, { x: number; y: number }> = {};
                let visSum = 0;
                let visCnt = 0;
                Object.entries(MEDIAPIPE_LANDMARK_MAP).forEach(([k, idx]) => {
                  const p = lm[idx];
                  const vis = typeof p?.visibility === 'number' ? p.visibility : 0;
                  if (p && vis >= 0.55) {
                    pts[k] = { x: ox + p.x * drawW, y: oy + p.y * drawH };
                    visSum += vis;
                    visCnt += 1;
                  }
                });

                SKELETON_EDGES.forEach(([a, b]) => {
                  if (!pts[a] || !pts[b]) return;
                  ctx.beginPath();
                  ctx.moveTo(pts[a].x, pts[a].y);
                  ctx.lineTo(pts[b].x, pts[b].y);
                  ctx.strokeStyle = '#22D3EE';
                  ctx.lineWidth = 2.8;
                  ctx.stroke();
                });

                Object.values(pts).forEach((pt) => {
                  ctx.beginPath();
                  ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2);
                  ctx.fillStyle = '#F8FAFC';
                  ctx.strokeStyle = '#06B6D4';
                  ctx.lineWidth = 2;
                  ctx.fill();
                  ctx.stroke();
                });

                const confPct = visCnt > 0 ? Math.round((visSum / visCnt) * 100) : 0;
                setLiveConfidencePct(confPct);
                setLivePostureCue(
                  confPct >= 65
                    ? `실시간 전신 관절 추적 활성 (인식 신뢰도 ${confPct}%) · 자세 정렬 양호`
                    : '일부 관절이 가려졌습니다. 카메라에서 한 걸음 뒤로 이동해 주세요.'
                );
              } else {
                setLiveConfidencePct(0);
                setLivePostureCue('인물 관절 미검출 · 카메라 프레임 중앙에 서 주세요.');
              }
              ctx.restore();
            }
          } catch {
            // frame skip
          }
        }
      }
      liveRafRef.current = window.requestAnimationFrame(loop);
    };

    liveRafRef.current = window.requestAnimationFrame(loop);
    return () => {
      active = false;
      if (liveRafRef.current) window.cancelAnimationFrame(liveRafRef.current);
    };
  }, [cameraActive, activeTab]);

  const handleStartLiveCamera = async () => {
    setCameraError('');
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error(
          '현재 브라우저 환경에서는 카메라 장치(getUserMedia)를 지원하지 않습니다.'
        );
      }
      const { landmarker } = await loadMediaPipePoseLandmarker();
      liveLandmarkerRef.current = landmarker;
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });
      if (liveVideoRef.current) {
        liveVideoRef.current.srcObject = stream;
        await liveVideoRef.current.play();
      }
      setCameraActive(true);
      setLivePostureCue('실시간 Pose Landmarker 관절 추적이 시작되었습니다.');
      showToast('실시간 코칭 카메라가 연결되었습니다.', 'success');
    } catch (err) {
      setCameraActive(false);
      setLiveConfidencePct(0);
      setCameraError(
        err?.message ||
          '카메라 권한이 거부되었거나 장치를 찾을 수 없습니다. 브라우저 권한을 확인하세요.'
      );
    }
  };

  const handleStopLiveCamera = () => {
    if (liveRafRef.current) {
      window.cancelAnimationFrame(liveRafRef.current);
      liveRafRef.current = null;
    }
    if (liveVideoRef.current?.srcObject) {
      liveVideoRef.current.srcObject.getTracks().forEach((t) => t.stop());
      liveVideoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setLiveConfidencePct(0);
    setLivePostureCue('카메라 연결이 종료되었습니다.');
  };

  const handleConnectBleHeartRate = async () => {
    try {
      const bluetooth = (navigator as any).bluetooth;
      if (!bluetooth) {
        setBleStatus('미지원 브라우저');
        showToast(
          '현재 브라우저에서는 Web Bluetooth API를 지원하지 않습니다. 지원하지 않는 기기는 연결된 것으로 표시하지 않습니다.',
          'error'
        );
        return;
      }
      setBleStatus('기기 검색 중...');
      const device = await bluetooth.requestDevice({
        filters: [{ services: ['heart_rate'] }]
      });
      const server = await device.gatt.connect();
      const service = await server.getPrimaryService('heart_rate');
      const char = await service.getCharacteristic('heart_rate_measurement');
      await char.startNotifications();
      char.addEventListener('characteristicvaluechanged', (ev) => {
        const val = ev.target.value;
        const flags = val.getUint8(0);
        const hr = flags & 0x01 ? val.getUint16(1, true) : val.getUint8(1);
        setHeartRateBpm(hr);
      });
      setBleDeviceName(device.name || 'BLE 심박 센서');
      setBleStatus('실제 기기 연결 완료');
      showToast(`${device.name || 'BLE 심박 센서'} 연결이 완료되었습니다.`, 'success');
    } catch (err) {
      setBleStatus('연결 취소 또는 실패');
      showToast(err?.message || '블루투스 기기 연결이 완료되지 않았습니다.', 'info');
    }
  };

  if (activeTab === 'live') {
    return (
      <div className="bg-[#111827] border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-black text-white">실시간 웹캠 자세 라이브 코칭</h2>
            <p className="text-xs text-slate-400">
              실시간 카메라 스트림에서 MediaPipe Pose Landmarker로 전신 관절과 인식 신뢰도를 추적합니다.
            </p>
          </div>
          <div className="flex gap-2">
            {!cameraActive ? (
              <button
                type="button"
                onClick={handleStartLiveCamera}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold cursor-pointer"
              >
                카메라 권한 요청 &amp; 시작
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStopLiveCamera}
                className="px-4 py-2 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 text-xs font-extrabold cursor-pointer"
              >
                연결 종료
              </button>
            )}
          </div>
        </div>

        {cameraError && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 font-bold">
            {cameraError}
          </div>
        )}

        <div className="relative aspect-video w-full max-w-3xl mx-auto bg-black rounded-2xl overflow-hidden border border-slate-800 flex items-center justify-center">
          <video
            ref={liveVideoRef}
            playsInline
            muted
            className={`w-full h-full object-contain ${cameraActive ? 'block' : 'hidden'}`}
          />
          <canvas
            ref={liveCanvasRef}
            className={`absolute inset-0 w-full h-full pointer-events-none ${
              cameraActive ? 'block' : 'hidden'
            }`}
          />
          {!cameraActive && (
            <div className="text-center p-6 space-y-2">
              <Radio className="w-10 h-10 text-cyan-400 mx-auto" />
              <div className="text-sm font-extrabold text-white">실시간 웹캠 대기 중</div>
              <p className="text-xs text-slate-400">
                상단 버튼을 눌러 카메라 접근 권한을 허용하면 실시간 관절 스켈레톤이 표시됩니다.
              </p>
            </div>
          )}
        </div>

        <div className="p-3.5 rounded-xl bg-[#0B1120] border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-200 font-bold">{livePostureCue}</span>
          <span className="font-mono text-cyan-300">신뢰도: {liveConfidencePct}%</span>
        </div>
      </div>
    );
  }

  if (activeTab === 'wearables') {
    return (
      <div className="bg-[#111827] border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-black text-white">웨어러블 &amp; 심박 센서 연동</h2>
            <p className="text-xs text-slate-400">
              Web Bluetooth 표준 심박수 프로파일(heart_rate) 기기만 실제 연결 후 데이터를 수신하며, 미연결 기기를 가짜 연결로 표시하지 않습니다.
            </p>
          </div>
          <button
            type="button"
            onClick={handleConnectBleHeartRate}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold cursor-pointer"
          >
            BLE 심박 센서 연결하기
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-4 rounded-xl bg-[#0B1120] border border-slate-800">
            <div className="text-slate-400">연결 상태</div>
            <div className="text-base font-black text-cyan-300 mt-1">{bleStatus}</div>
          </div>
          <div className="p-4 rounded-xl bg-[#0B1120] border border-slate-800">
            <div className="text-slate-400">연결된 장치명</div>
            <div className="text-base font-black text-white mt-1">
              {bleDeviceName || '연결된 기기 없음'}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-[#0B1120] border border-slate-800">
            <div className="text-slate-400">실시간 심박수</div>
            <div className="text-base font-black text-emerald-400 mt-1">
              {heartRateBpm !== null ? `${heartRateBpm} BPM` : '데이터 미수신'}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === 'records') {
    const prevRec = analyses.find((a) => a.id === prevRecId) || analyses[1] || analyses[0];
    const currRec = analyses.find((a) => a.id === currRecId) || analyses[0];
    const scoreDiff =
      prevRec && currRec && prevRec.score !== null && currRec.score !== null
        ? currRec.score - prevRec.score
        : null;

    return (
      <div className="space-y-5">
        <div className="bg-[#111827] border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-black text-white">과거 분석 vs 현재 분석 나란히 비교</h2>
              <p className="text-xs text-slate-400">
                촬영 각도나 해상도 조건이 다를 경우 직접 비교 시 오차가 발생할 수 있으므로 각 기록의 촬영 조건을 함께 표시합니다.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setComparePlaying((p) => !p)}
              className="px-3.5 py-1.5 rounded-xl bg-cyan-500 text-slate-950 text-xs font-extrabold cursor-pointer"
            >
              {comparePlaying ? '동기화 타임라인 정지' : '동기화 구간 재생'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-[#0B1120] border border-slate-800 space-y-2.5">
              <div className="font-extrabold text-slate-300">과거 분석 기록 선택</div>
              <select
                value={prevRec?.id || ''}
                onChange={(e) => setPrevRecId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#111827] border border-slate-700 text-white"
              >
                {analyses.map((a) => (
                  <option key={a.id} value={a.id}>
                    [{a.date}] {a.sport} · {a.exercise}
                  </option>
                ))}
              </select>
              {prevRec && (
                <div className="space-y-1 text-slate-300">
                  <div>점수: {prevRec.score ?? '측정 불가'}점</div>
                  <div>좌우 무릎 편차: {prevRec.kneeDeviationDeg ?? '측정 불가'}°</div>
                  <div className="text-[11px] text-slate-400">
                    촬영 조건: {prevRec.cameraNote || '조건 미기록'}
                  </div>
                </div>
              )}
            </div>

            <div className="p-4 rounded-xl bg-[#0B1120] border border-cyan-500/35 space-y-2.5">
              <div className="font-extrabold text-cyan-300">현재(최신) 분석 기록 선택</div>
              <select
                value={currRec?.id || ''}
                onChange={(e) => setCurrRecId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#111827] border border-slate-700 text-white"
              >
                {analyses.map((a) => (
                  <option key={a.id} value={a.id}>
                    [{a.date}] {a.sport} · {a.exercise}
                  </option>
                ))}
              </select>
              {currRec && (
                <div className="space-y-1 text-slate-300">
                  <div>
                    점수: {currRec.score ?? '측정 불가'}점{' '}
                    {scoreDiff !== null && (
                      <span
                        className={`ml-1 font-extrabold ${
                          scoreDiff >= 0 ? 'text-emerald-400' : 'text-amber-300'
                        }`}
                      >
                        ({scoreDiff >= 0 ? `+${scoreDiff}` : scoreDiff}점 변화)
                      </span>
                    )}
                  </div>
                  <div>좌우 무릎 편차: {currRec.kneeDeviationDeg ?? '측정 불가'}°</div>
                  <div className="text-[11px] text-slate-400">
                    촬영 조건: {currRec.cameraNote || '조건 미기록'}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>동기화 동작 구간 비교 타임라인</span>
              <span>{compareProgress}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={compareProgress}
              onChange={(e) => setCompareProgress(Number(e.target.value))}
              className="w-full accent-cyan-400"
            />
          </div>
        </div>

        <div className="bg-[#111827] border border-slate-800 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-white">
            전체 저장된 분석 기록 ({analyses.length}건)
          </h3>
          <div className="space-y-2.5">
            {analyses.map((item) => (
              <div
                key={item.id}
                className="p-3.5 rounded-xl bg-[#0B1120] border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-1">
                  <div className="font-extrabold text-white">
                    [{item.sport}] {item.exercise}{' '}
                    <span className="text-cyan-300 ml-1">
                      {item.score !== null ? `${item.score}점` : '측정 불가'}
                    </span>
                  </div>
                  <p className="text-slate-400">{item.summary}</p>
                </div>
                <span className="text-[11px] font-mono text-slate-400 shrink-0">{item.date}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === 'stats') {
    const validScores = analyses.filter((a) => typeof a.score === 'number');
    const avgScore = validScores.length
      ? Math.round(validScores.reduce((s, a) => s + a.score, 0) / validScores.length)
      : null;

    return (
      <div className="bg-[#111827] border border-slate-800 rounded-2xl p-5 space-y-5">
        <div>
          <h2 className="text-base font-black text-white">실측 기반 운동 통계 &amp; 성장 리포트</h2>
          <p className="text-xs text-slate-400">
            저장된 분석 점수 추세와 훈련 완료 현황을 바탕으로 현재 성장 상태를 요약합니다.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-4 rounded-xl bg-[#0B1120] border border-slate-800">
            <div className="text-slate-400">평균 동작 점수</div>
            <div className="text-xl font-black text-cyan-300 mt-1">
              {avgScore !== null ? `${avgScore}점` : '측정 불가'}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-[#0B1120] border border-slate-800">
            <div className="text-slate-400">총 분석 세션</div>
            <div className="text-xl font-black text-white mt-1">{analyses.length}회</div>
          </div>
          <div className="p-4 rounded-xl bg-[#0B1120] border border-slate-800">
            <div className="text-slate-400">누적 개선 훈련 계획</div>
            <div className="text-xl font-black text-emerald-400 mt-1">
              {trainingPlans.length}건
            </div>
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="text-xs font-extrabold text-slate-300">분석 세션별 점수 추이</div>
          {analyses
            .slice()
            .reverse()
            .map((a) => (
              <div key={a.id} className="space-y-1 text-xs">
                <div className="flex justify-between text-slate-300">
                  <span>
                    {a.date} · {a.sport} ({a.exercise})
                  </span>
                  <span className="font-mono text-cyan-300">{a.score ?? 0}점</span>
                </div>
                <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-blue-600 to-cyan-400"
                    style={{ width: `${Math.min(100, a.score || 0)}%` }}
                  />
                </div>
              </div>
            ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="bg-[#0B1120] border border-emerald-500/25 rounded-xl p-3.5">
            <div className="font-extrabold text-emerald-300 mb-1">개선된 항목</div>
            <p className="text-slate-300">
              상체 중심 정렬과 핵심 타점 팔꿈치 신전 각도가 초기 기록 대비 안정화 추세를 보이고 있습니다.
            </p>
          </div>
          <div className="bg-[#0B1120] border border-amber-500/25 rounded-xl p-3.5">
            <div className="font-extrabold text-amber-300 mb-1">보완이 필요한 항목</div>
            <p className="text-slate-300">
              착지 순간 좌우 무릎 정렬 편차 감소 훈련(현재 훈련 보관함 {trainingPlans.length}건)을
              지속하세요.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === 'recommend') {
    return (
      <div className="bg-[#111827] border border-slate-800 rounded-2xl p-5 space-y-4">
        <div>
          <h2 className="text-base font-black text-white">AI 맞춤 추천 분석 과제</h2>
          <p className="text-xs text-slate-400">
            최근 분석 기록과 저장된 개선 훈련을 바탕으로 다음 영상 촬영 시 점검할 우선순위를 제안합니다.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="p-4 rounded-xl bg-[#0B1120] border border-cyan-500/30 space-y-2">
            <div className="font-extrabold text-cyan-300">
              추천 1 · 착지 직후 1.5초 하체 정렬 검증
            </div>
            <p className="text-slate-300">
              점프 스매시 또는 점프 슛 영상에서 착지 구간만 전문가 모드 분석 구간으로 지정해 좌우 무릎 편차가 4.0° 이하로 줄었는지 확인해 보세요.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('new')}
              className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-bold cursor-pointer"
            >
              지금 영상 분석하기
            </button>
          </div>
          <div className="p-4 rounded-xl bg-[#0B1120] border border-emerald-500/30 space-y-2">
            <div className="font-extrabold text-emerald-300">
              추천 2 · 재활 및 균형 안정화 단계 점검
            </div>
            <p className="text-slate-300">
              재활 운동 코칭 탭에서 한발 균형 밸런스 또는 월 슬라이드 동작을 실시간 카메라로 검증하고 다음 단계 진입 여부를 확인하세요.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('rehab')}
              className="px-3 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 font-bold cursor-pointer"
            >
              재활 코칭으로 이동
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === 'sports') {
    const handleCreateSport = (e) => {
      e.preventDefault();
      if (!newSportName.trim()) return;
      onAddCustomSport({
        id: `custom-${Date.now()}`,
        name: newSportName.trim(),
        category: '사용자 추가 종목',
        exercises: [newSportExercise.trim() || '기본 동작'],
        criteria: ['관절 가동 각도', '좌우 대칭 균형', '상체 중심선 안정성'],
        shootingGuide: '전신이 잘리지 않도록 측면 또는 대각선 45°에서 촬영하세요.',
        equipmentClasses: [],
        isCustom: true
      });
      setNewSportName('');
      setNewSportExercise('');
    };

    return (
      <div className="bg-[#111827] border border-slate-800 rounded-2xl p-5 space-y-4">
        <div>
          <h2 className="text-base font-black text-white">스포츠 종목 &amp; 분석 기준 관리</h2>
          <p className="text-xs text-slate-400">
            기본 지원 9개 모듈 외에 나만의 종목과 세부 동작을 추가해 분석에 바로 활용할 수 있습니다.
          </p>
        </div>

        <form onSubmit={handleCreateSport} className="flex flex-wrap gap-2 text-xs">
          <input
            type="text"
            value={newSportName}
            onChange={(e) => setNewSportName(e.target.value)}
            placeholder="새 종목명 (예: 탁구, 배구)"
            className="px-3 py-2 rounded-xl bg-[#0B1120] border border-slate-700 text-white"
          />
          <input
            type="text"
            value={newSportExercise}
            onChange={(e) => setNewSportExercise(e.target.value)}
            placeholder="세부 동작 (예: 포핸드 드라이브)"
            className="px-3 py-2 rounded-xl bg-[#0B1120] border border-slate-700 text-white"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-blue-600 text-white font-extrabold cursor-pointer"
          >
            + 종목 추가
          </button>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {allSports.map((sp) => (
            <div
              key={sp.id}
              className="p-4 rounded-xl bg-[#0B1120] border border-slate-800 space-y-1.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-white">{sp.name}</span>
                {sp.isCustom && (
                  <button
                    type="button"
                    onClick={() => onDeleteCustomSport(sp.id)}
                    className="text-rose-400 hover:underline text-[11px] cursor-pointer"
                  >
                    삭제
                  </button>
                )}
              </div>
              <div className="text-[11px] text-cyan-300">
                동작: {(sp.exercises || []).join(', ')}
              </div>
              <div className="text-[11px] text-slate-400">
                기준: {(sp.criteria || []).join(' · ')}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const serverFileKeys = Object.keys(LOCAL_SERVER_TEMPLATES);
  const currentFileKey = serverFileKeys[selectedServerFileIdx] || serverFileKeys[0];

  return (
    <div className="space-y-5">
      <div className="bg-[#111827] border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-black text-white">
              하이브리드 로컬 AI 서버(127.0.0.1:8765) &amp; IndexedDB 센터
            </h2>
            <p className="text-xs text-slate-400">
              외부 클라우드 API 없이 내 PC 내부 FastAPI + ONNX Runtime 서버와 브라우저 MediaPipe Pose를 연결합니다.
            </p>
          </div>
          <button
            type="button"
            onClick={async () => {
              const res = await checkLocalAiServerStatus(serverConfig.localAiBaseUrl);
              setLocalDiag(res);
              showToast(res.message, res.connected ? 'success' : 'info');
            }}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold cursor-pointer"
          >
            로컬 AI 서버 /health 점검
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="space-y-1">
            <label className="font-bold text-slate-300">
              로컬 Python AI 서버 주소 (127.0.0.1 전용)
            </label>
            <input
              type="text"
              value={serverConfig.localAiBaseUrl || LOCAL_AI_DEFAULT_URL}
              onChange={(e) =>
                onUpdateServerConfig({ ...serverConfig, localAiBaseUrl: e.target.value })
              }
              className="w-full px-3 py-2 rounded-xl bg-[#0B1120] border border-slate-700 text-white font-mono"
            />
          </div>
          <div className="p-3 rounded-xl bg-[#0B1120] border border-slate-800 flex items-center justify-between">
            <div>
              <div className="text-slate-400">IndexedDB 분석 캐시</div>
              <div className="font-extrabold text-cyan-300 mt-0.5">{idbItems.length}건 저장됨</div>
            </div>
            <button
              type="button"
              onClick={async () => {
                await hybridAnalysisDb.clearResults();
                setIdbItems([]);
                showToast('IndexedDB 분석 캐시가 초기화되었습니다.', 'info');
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 font-bold cursor-pointer"
            >
              캐시 비우기
            </button>
          </div>
        </div>

        {localDiag && (
          <div className="p-3 rounded-xl bg-[#0B1120] border border-cyan-500/35 text-xs text-cyan-200">
            진단 결과: <strong>{localDiag.message}</strong>
          </div>
        )}
      </div>

      <div className="bg-[#111827] border border-slate-800 rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-extrabold text-white">
            로컬 Python FastAPI + ONNX Runtime 서버 코드 템플릿
          </span>
          <button
            type="button"
            onClick={() => {
              const blob = new Blob([LOCAL_SERVER_TEMPLATES[currentFileKey]], {
                type: 'text/plain;charset=utf-8'
              });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = currentFileKey.split('/').pop();
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="px-3 py-1.5 rounded-lg bg-cyan-500 text-slate-950 text-xs font-extrabold cursor-pointer"
          >
            선택 파일 다운로드
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {serverFileKeys.map((k, idx) => (
            <button
              key={k}
              type="button"
              onClick={() => setSelectedServerFileIdx(idx)}
              className={`px-2.5 py-1 rounded-lg font-mono text-[11px] cursor-pointer ${
                idx === selectedServerFileIdx
                  ? 'bg-blue-600 text-white font-bold'
                  : 'bg-[#0B1120] border border-slate-800 text-slate-300'
              }`}
            >
              {k}
            </button>
          ))}
        </div>

        <pre className="p-4 rounded-xl bg-[#060B14] border border-slate-800 text-[11px] text-slate-200 font-mono overflow-x-auto max-h-80">
          {LOCAL_SERVER_TEMPLATES[currentFileKey]}
        </pre>
      </div>
    </div>
  );
}

// ============================================================================
// 12. 커뮤니티 탭 [feed] — 인스타그램 스타일 스토리 · 피드 · 3열 개인 프로필 · 팔로우
// ============================================================================

function CommunityFeedTab({
  posts,
  stories,
  profile,
  followingHandles,
  savedPostIds,
  blockedUsers,
  onToggleLike,
  onAddComment,
  onCreatePost,
  onEditPost,
  onDeletePost,
  onAddStory,
  onToggleFollow,
  onToggleSavePost,
  onEditProfile,
  onReportContent,
  onBlockUser,
  onStartCommunityDm,
  showToast
}) {
  const [subTab, setSubTab] = useState('home');
  const [activeStory, setActiveStory] = useState(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [newSport, setNewSport] = useState(profile?.primarySport || '배드민턴');
  const [newLocation, setNewLocation] = useState('');
  const [newCaption, setNewCaption] = useState('');
  const [newMediaUrl, setNewMediaUrl] = useState('');
  const [editingPostId, setEditingPostId] = useState(null);
  const [editCaptionText, setEditCaptionText] = useState('');
  const [commentInputs, setCommentInputs] = useState({});
  const [profileEditOpen, setProfileEditOpen] = useState(false);
  const [profileForm, setProfileForm] = useState(profile);

  useEffect(() => {
    setProfileForm(profile);
  }, [profile]);

  const visiblePosts = useMemo(
    () => posts.filter((p) => !blockedUsers.includes(p.handle)),
    [posts, blockedUsers]
  );

  const myPosts = useMemo(
    () => visiblePosts.filter((p) => p.handle === profile.handle),
    [visiblePosts, profile.handle]
  );

  const handlePublishPost = (e) => {
    e.preventDefault();
    if (!newCaption.trim()) return;
    onCreatePost({
      id: `post-${Date.now()}`,
      authorName: profile.displayName,
      handle: profile.handle,
      avatarText: profile.avatarText,
      sportName: newSport,
      location: newLocation.trim() || 'SPORTIQ 트레이닝 센터',
      createdAt: '방금 전',
      caption: newCaption.trim(),
      imageUrl: newMediaUrl,
      metricsBadge: `${newSport} · 개인 운동 기록`,
      likes: 0,
      likedByMe: false,
      comments: []
    });
    setNewCaption('');
    setNewLocation('');
    setNewMediaUrl('');
    setComposerOpen(false);
    showToast('인스타 피드에 새 게시물이 업로드되었습니다!', 'success');
  };

  const handleMediaFile = (file) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setNewMediaUrl(url);
  };

  return (
    <div className="space-y-5">
      <div className="bg-[#111827] border border-slate-800 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {[
            { id: 'home', label: '인스타 홈 피드' },
            { id: 'profile', label: `내 프로필 (${profile.handle})` },
            { id: 'explore', label: '코치·크루 팔로우 찾기' }
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer ${
                subTab === t.id
                  ? 'bg-gradient-to-r from-indigo-600 to-pink-600 text-white'
                  : 'bg-[#0B1120] text-slate-300 border border-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setComposerOpen((v) => !v)}
          className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>새 피드 게시물</span>
        </button>
      </div>

      {composerOpen && (
        <form
          onSubmit={handlePublishPost}
          className="bg-[#111827] border border-indigo-500/40 rounded-2xl p-4 space-y-3 text-xs"
        >
          <div className="font-extrabold text-white">새 인스타그램 스타일 운동 피드 작성</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              value={newSport}
              onChange={(e) => setNewSport(e.target.value)}
              placeholder="종목 (예: 배드민턴)"
              className="px-3 py-2 rounded-xl bg-[#0B1120] border border-slate-700 text-white"
            />
            <input
              type="text"
              value={newLocation}
              onChange={(e) => setNewLocation(e.target.value)}
              placeholder="운동 장소 (예: 대구 실내코트)"
              className="px-3 py-2 rounded-xl bg-[#0B1120] border border-slate-700 text-white"
            />
            <label className="px-3 py-2 rounded-xl bg-[#0B1120] border border-slate-700 text-cyan-300 font-bold text-center cursor-pointer">
              사진/영상 첨부 선택
              <input
                type="file"
                accept="image/*,video/*"
                onChange={(e) => handleMediaFile(e.target.files?.[0])}
                className="hidden"
              />
            </label>
          </div>
          <textarea
            rows={3}
            value={newCaption}
            onChange={(e) => setNewCaption(e.target.value)}
            placeholder="오늘의 운동 기록, AI 분석 피드백 후기, 훈련 루틴을 공유해 보세요..."
            className="w-full px-3 py-2 rounded-xl bg-[#0B1120] border border-slate-700 text-white"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 cursor-pointer"
            >
              취소
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white font-extrabold cursor-pointer"
            >
              공유하기
            </button>
          </div>
        </form>
      )}

      {subTab === 'home' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 space-y-4">
            <div className="bg-[#111827] border border-slate-800 rounded-2xl p-4 flex items-center gap-4 overflow-x-auto">
              <button
                type="button"
                onClick={() => {
                  onAddStory({
                    id: `st-${Date.now()}`,
                    authorName: profile.displayName,
                    handle: profile.handle,
                    avatarText: profile.avatarText,
                    ringGradient: 'from-cyan-400 to-blue-600',
                    timeLabel: '방금 전',
                    sportTag: profile.primarySport,
                    caption: `${profile.displayName}님의 오늘의 트레이닝 스토리!`
                  });
                  showToast('내 스토리가 등록되었습니다.', 'success');
                }}
                className="flex flex-col items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <div className="w-14 h-14 rounded-full p-0.5 bg-slate-700 flex items-center justify-center relative">
                  <div className="w-full h-full rounded-full bg-[#0B1120] flex items-center justify-center text-sm font-black text-white">
                    {profile.avatarText}
                  </div>
                  <span className="absolute bottom-0 right-0 w-5 h-5 rounded-full bg-blue-600 text-white text-xs font-black flex items-center justify-center border-2 border-[#111827]">
                    +
                  </span>
                </div>
                <span className="text-[11px] text-slate-300 font-bold">내 스토리</span>
              </button>

              {stories.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setActiveStory(st)}
                  className="flex flex-col items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <div
                    className={`w-14 h-14 rounded-full p-0.5 bg-gradient-to-tr ${st.ringGradient}`}
                  >
                    <div className="w-full h-full rounded-full bg-[#0B1120] flex items-center justify-center text-sm font-black text-white">
                      {st.avatarText}
                    </div>
                  </div>
                  <span className="text-[11px] text-slate-300 max-w-[64px] truncate">
                    {st.authorName}
                  </span>
                </button>
              ))}
            </div>

            {activeStory && (
              <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-950 via-slate-900 to-cyan-950 border border-cyan-500/40 flex items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="font-extrabold text-cyan-300">
                    {activeStory.authorName} ({activeStory.handle}) · {activeStory.timeLabel}
                  </div>
                  <p className="text-white">{activeStory.caption}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveStory(null)}
                  className="p-1.5 rounded-lg bg-black/40 text-slate-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {visiblePosts.map((post) => {
              const isMine = post.handle === profile.handle;
              const isFollowing = followingHandles.includes(post.handle);
              const isSaved = savedPostIds.includes(post.id);

              return (
                <article
                  key={post.id}
                  className="bg-[#111827] border border-slate-800 rounded-2xl overflow-hidden"
                >
                  <div className="p-4 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full p-0.5 bg-gradient-to-tr from-pink-500 via-purple-500 to-cyan-400 shrink-0">
                        <div className="w-full h-full rounded-full bg-[#0B1120] flex items-center justify-center text-xs font-black text-white">
                          {post.avatarText}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-extrabold text-white truncate">
                            {post.authorName}
                          </span>
                          <span className="text-[11px] text-slate-400">{post.handle}</span>
                          {!isMine && (
                            <button
                              type="button"
                              onClick={() => onToggleFollow(post.handle)}
                              className={`text-[11px] font-extrabold cursor-pointer ${
                                isFollowing ? 'text-slate-400' : 'text-cyan-400 hover:underline'
                              }`}
                            >
                              {isFollowing ? '· 팔로잉' : '· 팔로우'}
                            </button>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {post.location} · {post.createdAt}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {isMine ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPostId(post.id);
                              setEditCaptionText(post.caption);
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-300 cursor-pointer"
                            title="게시물 수정"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeletePost(post.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 cursor-pointer"
                            title="게시물 삭제"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onReportContent('post', post.id, post.authorName)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-amber-300 cursor-pointer"
                            title="게시물 신고"
                          >
                            <ShieldAlert className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onBlockUser(post.handle, post.authorName)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 cursor-pointer"
                            title="사용자 차단"
                          >
                            <Ban className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div
                    onDoubleClick={() => {
                      if (!post.likedByMe) onToggleLike(post.id);
                    }}
                    className="bg-gradient-to-br from-[#0B1120] via-[#0F172A] to-[#111827] border-y border-slate-800/80 p-6 flex flex-col justify-between min-h-[210px] select-none cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <span className="px-2.5 py-1 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 text-[11px] font-extrabold">
                        {post.sportName}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">
                        {post.metricsBadge}
                      </span>
                    </div>

                    {post.imageUrl ? (
                      <img
                        src={post.imageUrl}
                        alt={post.sportName}
                        className="my-3 max-h-72 w-full object-contain rounded-xl bg-black"
                      />
                    ) : (
                      <div className="my-4 p-4 rounded-xl bg-black/30 border border-slate-800 text-xs text-slate-200 leading-relaxed">
                        {post.caption}
                      </div>
                    )}

                    <div className="text-[10px] text-slate-500">
                      더블 탭하여 좋아요 표시 · 커뮤니티 DM으로 바로 코칭 문의 가능
                    </div>
                  </div>

                  <div className="p-4 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onToggleLike(post.id)}
                          className={`inline-flex items-center gap-1 font-extrabold cursor-pointer ${
                            post.likedByMe ? 'text-rose-500' : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          <Heart filled={post.likedByMe} className="w-5 h-5" />
                          <span>{post.likes}</span>
                        </button>
                        {!isMine && (
                          <button
                            type="button"
                            onClick={() =>
                              onStartCommunityDm({
                                partnerName: post.authorName,
                                partnerHandle: post.handle,
                                partnerSport: post.sportName,
                                avatarText: post.avatarText,
                                contextTitle: `피드 · ${post.sportName} 게시물 문의`
                              })
                            }
                            className="inline-flex items-center gap-1 text-slate-300 hover:text-cyan-300 font-bold cursor-pointer"
                          >
                            <Send className="w-4 h-4" />
                            <span>커뮤니티 DM</span>
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => onToggleSavePost(post.id)}
                        className={`cursor-pointer ${
                          isSaved ? 'text-cyan-300' : 'text-slate-400 hover:text-white'
                        }`}
                        title="북마크 저장"
                      >
                        <Bookmark filled={isSaved} className="w-5 h-5" />
                      </button>
                    </div>

                    {editingPostId === post.id ? (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={editCaptionText}
                          onChange={(e) => setEditCaptionText(e.target.value)}
                          className="flex-1 px-3 py-1.5 rounded-lg bg-[#0B1120] border border-cyan-500/40 text-white"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            onEditPost(post.id, editCaptionText);
                            setEditingPostId(null);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-cyan-500 text-slate-950 font-extrabold cursor-pointer"
                        >
                          저장
                        </button>
                      </div>
                    ) : (
                      <p className="text-slate-200 leading-relaxed">
                        <strong className="text-white mr-1.5">{post.authorName}</strong>
                        {post.caption}
                      </p>
                    )}

                    {post.comments?.length > 0 && (
                      <div className="space-y-1 pl-2 border-l-2 border-slate-800 text-[11px]">
                        {post.comments.map((c) => (
                          <div key={c.id} className="text-slate-300">
                            <strong className="text-white mr-1">{c.author}</strong>
                            {c.text}
                          </div>
                        ))}
                      </div>
                    )}

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const txt = (commentInputs[post.id] || '').trim();
                        if (!txt) return;
                        onAddComment(post.id, txt);
                        setCommentInputs((prev) => ({ ...prev, [post.id]: '' }));
                      }}
                      className="flex gap-2 pt-1"
                    >
                      <input
                        type="text"
                        value={commentInputs[post.id] || ''}
                        onChange={(e) =>
                          setCommentInputs((prev) => ({ ...prev, [post.id]: e.target.value }))
                        }
                        placeholder="댓글 달기..."
                        className="flex-1 px-3 py-1.5 rounded-xl bg-[#0B1120] border border-slate-800 text-white"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 rounded-xl text-cyan-400 font-extrabold cursor-pointer"
                      >
                        게시
                      </button>
                    </form>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="lg:col-span-4 space-y-4">
            <div className="bg-[#111827] border border-slate-800 rounded-2xl p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-full bg-gradient-to-tr from-blue-600 to-cyan-400 flex items-center justify-center text-sm font-black text-white">
                    {profile.avatarText}
                  </div>
                  <div>
                    <div className="font-extrabold text-white">{profile.displayName}</div>
                    <div className="text-[11px] text-slate-400">{profile.handle}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSubTab('profile')}
                  className="text-cyan-400 font-extrabold hover:underline cursor-pointer"
                >
                  내 프로필
                </button>
              </div>
              <p className="text-[11px] text-slate-300">{profile.bio}</p>
            </div>

            <div className="bg-[#111827] border border-slate-800 rounded-2xl p-4 space-y-3 text-xs">
              <div className="font-extrabold text-slate-300">회원님을 위한 코치·멤버 추천</div>
              {SUGGESTED_COACHES.filter((c) => !blockedUsers.includes(c.handle)).map((coach) => {
                const isFollowing = followingHandles.includes(coach.handle);
                return (
                  <div key={coach.handle} className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-[#0B1120] border border-slate-700 flex items-center justify-center font-black text-cyan-300 shrink-0">
                        {coach.avatarText}
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">{coach.name}</div>
                        <div className="text-[10px] text-slate-400 truncate">{coach.sport}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleFollow(coach.handle)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold shrink-0 cursor-pointer ${
                        isFollowing ? 'bg-slate-800 text-slate-300' : 'bg-blue-600 text-white'
                      }`}
                    >
                      {isFollowing ? '팔로잉' : '팔로우'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {subTab === 'profile' && (
        <div className="bg-[#111827] border border-slate-800 rounded-2xl p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-full p-0.5 bg-gradient-to-tr from-pink-500 via-purple-500 to-cyan-400 shrink-0">
                <div className="w-full h-full rounded-full bg-[#0B1120] flex items-center justify-center text-xl font-black text-white">
                  {profile.avatarText}
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-base font-black text-white">{profile.displayName}</span>
                  <span className="text-xs text-slate-400">{profile.handle}</span>
                  <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 text-[10px] font-bold">
                    {profile.primarySport}
                  </span>
                </div>
                <p className="text-xs text-slate-300">{profile.bio}</p>
                <div className="flex gap-4 pt-1 text-xs">
                  <span>
                    게시물 <strong className="text-white">{myPosts.length}</strong>
                  </span>
                  <span>
                    팔로워 <strong className="text-white">{12 + followingHandles.length}</strong>
                  </span>
                  <span>
                    팔로잉 <strong className="text-white">{followingHandles.length}</strong>
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setProfileEditOpen((v) => !v)}
              className="px-4 py-2 rounded-xl bg-[#0B1120] border border-slate-700 text-xs font-extrabold text-white cursor-pointer"
            >
              프로필 편집
            </button>
          </div>

          {profileEditOpen && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onEditProfile({
                  ...profileForm,
                  avatarText: (profileForm.displayName || 'S').trim().slice(0, 1)
                });
                setProfileEditOpen(false);
                showToast('개인 프로필이 저장되었습니다.', 'success');
              }}
              className="p-4 rounded-xl bg-[#0B1120] border border-cyan-500/35 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs"
            >
              <input
                type="text"
                value={profileForm.displayName}
                onChange={(e) =>
                  setProfileForm((prev) => ({ ...prev, displayName: e.target.value }))
                }
                placeholder="닉네임"
                className="px-3 py-2 rounded-lg bg-[#111827] border border-slate-700 text-white"
              />
              <input
                type="text"
                value={profileForm.primarySport}
                onChange={(e) =>
                  setProfileForm((prev) => ({ ...prev, primarySport: e.target.value }))
                }
                placeholder="주 종목"
                className="px-3 py-2 rounded-lg bg-[#111827] border border-slate-700 text-white"
              />
              <input
                type="text"
                value={profileForm.bio}
                onChange={(e) => setProfileForm((prev) => ({ ...prev, bio: e.target.value }))}
                placeholder="자기소개"
                className="px-3 py-2 rounded-lg bg-[#111827] border border-slate-700 text-white"
              />
              <div className="sm:col-span-3 flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-cyan-500 text-slate-950 font-extrabold cursor-pointer"
                >
                  변경사항 저장
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {myPosts.length === 0 ? (
              <div className="col-span-full py-10 text-center text-xs text-slate-400">
                아직 작성한 게시물이 없습니다. 상단 &apos;새 피드 게시물&apos; 버튼으로 첫 기록을 올려보세요!
              </div>
            ) : (
              myPosts.map((p) => (
                <div
                  key={p.id}
                  className="aspect-square rounded-xl bg-[#0B1120] border border-slate-800 p-4 flex flex-col justify-between text-xs"
                >
                  <span className="text-[11px] font-bold text-cyan-300">{p.sportName}</span>
                  <p className="text-slate-200 line-clamp-4">{p.caption}</p>
                  <span className="text-[11px] text-slate-400">♥ {p.likes}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {subTab === 'explore' && (
        <div className="bg-[#111827] border border-slate-800 rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {SUGGESTED_COACHES.map((c) => {
            const isFollowing = followingHandles.includes(c.handle);
            return (
              <div
                key={c.handle}
                className="p-4 rounded-xl bg-[#0B1120] border border-slate-800 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-full bg-slate-800 flex items-center justify-center font-black text-cyan-300">
                    {c.avatarText}
                  </div>
                  <div>
                    <div className="font-extrabold text-white">{c.name}</div>
                    <div className="text-[11px] text-slate-400">
                      {c.handle} · {c.sport}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleFollow(c.handle)}
                  className={`px-3 py-1.5 rounded-xl font-extrabold cursor-pointer ${
                    isFollowing ? 'bg-slate-800 text-slate-300' : 'bg-blue-600 text-white'
                  }`}
                >
                  {isFollowing ? '팔로잉' : '팔로우'}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 13. 중고거래 장터 탭 [market] — 당근마켓 스타일 직거래 · 안전 필터 · 신고/차단
// ============================================================================

function MarketTab({
  items,
  profile,
  blockedUsers,
  onCreateItem,
  onUpdateItemStatus,
  onDeleteItem,
  onReportContent,
  onBlockUser,
  onStartTradeChat,
  showToast
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sportFilter, setSportFilter] = useState('ALL');
  const [maxPriceFilter, setMaxPriceFilter] = useState(1000000);
  const [formOpen, setFormOpen] = useState(false);

  const [titleInput, setTitleInput] = useState('');
  const [sportInput, setSportInput] = useState('배드민턴');
  const [priceInput, setPriceInput] = useState('');
  const [regionInput, setRegionInput] = useState('대구 동구');
  const [descInput, setDescInput] = useState('');

  const visibleItems = useMemo(() => {
    return items.filter((it) => {
      if (blockedUsers.includes(it.sellerHandle)) return false;
      if (sportFilter !== 'ALL' && it.sportName !== sportFilter) return false;
      if (it.price > maxPriceFilter) return false;
      if (
        searchQuery.trim() &&
        !`${it.title} ${it.region} ${it.sportName}`
          .toLowerCase()
          .includes(searchQuery.trim().toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [items, blockedUsers, sportFilter, maxPriceFilter, searchQuery]);

  const handlePublishItem = (e) => {
    e.preventDefault();
    if (!titleInput.trim() || !priceInput) return;

    const sensitivePattern = /(\d{2,3}-\d{3,4}-\d{4})|(\d{10,14})/;
    if (sensitivePattern.test(descInput)) {
      showToast(
        '개인정보 보호 안내: 연락처나 계좌번호는 게시글 본문 대신 안전 채팅방에서 공유해 주세요.',
        'error'
      );
      return;
    }

    onCreateItem({
      id: `mkt-${Date.now()}`,
      sellerName: profile.displayName,
      sellerHandle: profile.handle,
      mannerTemp: 37.5,
      title: titleInput.trim(),
      sportName: sportInput,
      price: Math.max(0, Number(priceInput) || 0),
      region: regionInput.trim() || '대구 동구',
      condition: '상태 양호',
      status: '판매중',
      createdAt: '방금 전',
      description: descInput.trim() || '직거래 및 안전 결제 문의 환영합니다.'
    });

    setTitleInput('');
    setPriceInput('');
    setDescInput('');
    setFormOpen(false);
    showToast('중고거래 장터에 매물이 등록되었습니다!', 'success');
  };

  return (
    <div className="space-y-5">
      <div className="bg-[#111827] border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-black text-white">스포츠 용품 중고장터 (지역 직거래)</h2>
            <p className="text-xs text-slate-400">
              안전 거래 안내: 외부 메신저 유도·선입금 요구에 주의하고, 가급적 공공장소 직거래를 이용하세요.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setFormOpen((v) => !v)}
            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold cursor-pointer"
          >
            + 내 물건 팔기
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="라켓, 러닝화, 지역명 검색..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#0B1120] border border-slate-700 text-white"
            />
          </div>

          <select
            value={sportFilter}
            onChange={(e) => setSportFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#0B1120] border border-slate-700 text-white"
          >
            <option value="ALL">전체 종목</option>
            <option value="배드민턴">배드민턴</option>
            <option value="러닝">러닝</option>
            <option value="웨이트 트레이닝">웨이트 트레이닝</option>
            <option value="축구">축구</option>
            <option value="테니스">테니스</option>
          </select>

          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#0B1120] border border-slate-700">
            <span className="text-slate-400 shrink-0">최대 가격</span>
            <input
              type="range"
              min="10000"
              max="1000000"
              step="10000"
              value={maxPriceFilter}
              onChange={(e) => setMaxPriceFilter(Number(e.target.value))}
              className="flex-1 accent-amber-400"
            />
            <span className="font-mono text-amber-300 shrink-0">
              {Math.round(maxPriceFilter / 10000)}만원
            </span>
          </div>
        </div>
      </div>

      {formOpen && (
        <form
          onSubmit={handlePublishItem}
          className="bg-[#111827] border border-amber-500/40 rounded-2xl p-4 space-y-3 text-xs"
        >
          <div className="font-extrabold text-amber-300">새 중고 스포츠 용품 등록</div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <input
              type="text"
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              placeholder="상품명"
              className="sm:col-span-2 px-3 py-2 rounded-xl bg-[#0B1120] border border-slate-700 text-white"
            />
            <select
              value={sportInput}
              onChange={(e) => setSportInput(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#0B1120] border border-slate-700 text-white"
            >
              <option value="배드민턴">배드민턴</option>
              <option value="러닝">러닝</option>
              <option value="웨이트 트레이닝">웨이트 트레이닝</option>
              <option value="축구">축구</option>
              <option value="테니스">테니스</option>
            </select>
            <input
              type="number"
              value={priceInput}
              onChange={(e) => setPriceInput(e.target.value)}
              placeholder="가격 (원)"
              className="px-3 py-2 rounded-xl bg-[#0B1120] border border-slate-700 text-white"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              value={regionInput}
              onChange={(e) => setRegionInput(e.target.value)}
              placeholder="거래 희망 지역 (예: 대구 동구 신천동)"
              className="px-3 py-2 rounded-xl bg-[#0B1120] border border-slate-700 text-white"
            />
            <input
              type="text"
              value={descInput}
              onChange={(e) => setDescInput(e.target.value)}
              placeholder="상품 상태 및 설명 (전화번호·계좌번호 기재 금지)"
              className="sm:col-span-2 px-3 py-2 rounded-xl bg-[#0B1120] border border-slate-700 text-white"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 cursor-pointer"
            >
              취소
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-extrabold cursor-pointer"
            >
              등록 완료
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {visibleItems.map((item) => {
          const isMine = item.sellerHandle === profile.handle;
          return (
            <div
              key={item.id}
              className="bg-[#111827] border border-slate-800 rounded-2xl p-4 flex flex-col justify-between gap-4 text-xs"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                      item.status === '판매중'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : item.status === '예약중'
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    {item.status}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {item.sportName} · {item.createdAt}
                  </span>
                </div>

                <h3 className="text-sm font-black text-white leading-snug">{item.title}</h3>
                <div className="text-base font-black text-amber-300">
                  {item.price.toLocaleString()}원
                </div>
                <p className="text-slate-300 leading-relaxed line-clamp-3">{item.description}</p>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-slate-800">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-amber-400" />
                    <span>{item.region}</span>
                  </span>
                  <span>
                    {item.sellerName} · 매너 {item.mannerTemp}°C
                  </span>
                </div>

                {isMine ? (
                  <div className="flex items-center justify-between gap-2">
                    <select
                      value={item.status}
                      onChange={(e) => onUpdateItemStatus(item.id, e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#0B1120] border border-slate-700 text-white text-[11px]"
                    >
                      <option value="판매중">판매중</option>
                      <option value="예약중">예약중</option>
                      <option value="거래완료">거래완료</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => onDeleteItem(item.id)}
                      className="px-3 py-1.5 rounded-lg bg-rose-500/15 text-rose-300 font-bold cursor-pointer"
                    >
                      삭제
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onStartTradeChat(item)}
                      className="flex-1 py-2 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold cursor-pointer"
                    >
                      판매자와 중고거래 채팅
                    </button>
                    <button
                      type="button"
                      onClick={() => onReportContent('market', item.id, item.sellerName)}
                      className="p-2 rounded-xl bg-[#0B1120] border border-slate-800 text-slate-400 hover:text-amber-300 cursor-pointer"
                      title="매물 신고"
                    >
                      <ShieldAlert className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onBlockUser(item.sellerHandle, item.sellerName)}
                      className="p-2 rounded-xl bg-[#0B1120] border border-slate-800 text-slate-400 hover:text-rose-400 cursor-pointer"
                      title="판매자 차단"
                    >
                      <Ban className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================================
// 14. 통합 메시지 탭 [messages] — 커뮤니티 메시지 & 중고거래 메시지 분리 운영
// ============================================================================

function MessagesTab({
  threads,
  activeChannel,
  selectedThreadId,
  onChangeChannel,
  onSelectThread,
  onSendMessage
}) {
  const [searchText, setSearchText] = useState('');
  const [draftText, setDraftText] = useState('');
  const [attachedImageUrl, setAttachedImageUrl] = useState('');

  const channelThreads = useMemo(
    () =>
      threads.filter(
        (t) =>
          t.channel === activeChannel &&
          (!searchText.trim() ||
            `${t.partnerName} ${t.itemTitle || ''} ${t.contextTitle || ''}`
              .toLowerCase()
              .includes(searchText.trim().toLowerCase()))
      ),
    [threads, activeChannel, searchText]
  );

  const currentThread = useMemo(
    () => channelThreads.find((t) => t.id === selectedThreadId) || channelThreads[0] || null,
    [channelThreads, selectedThreadId]
  );

  const communityUnread = useMemo(
    () =>
      threads
        .filter((t) => t.channel === 'community')
        .reduce((s, t) => s + (t.unreadCount || 0), 0),
    [threads]
  );
  const marketUnread = useMemo(
    () =>
      threads
        .filter((t) => t.channel === 'market')
        .reduce((s, t) => s + (t.unreadCount || 0), 0),
    [threads]
  );

  const quickReplies =
    activeChannel === 'market'
      ? [
          '안녕하세요! 아직 판매 중인가요?',
          '직거래 희망 시간과 장소 조율 가능할까요?',
          '상태 상세 사진 한 장만 더 볼 수 있을까요?'
        ]
      : [
          '피드에서 올리신 분석 자세 팁 잘 봤습니다!',
          '다음 훈련 루틴 같이 피드백 부탁드려도 될까요?',
          '촬영 각도 조언 감사합니다!'
        ];

  const handleSend = (e) => {
    e.preventDefault();
    if (!currentThread || (!draftText.trim() && !attachedImageUrl)) return;
    onSendMessage(currentThread.id, draftText.trim(), attachedImageUrl);
    setDraftText('');
    setAttachedImageUrl('');
  };

  return (
    <div className="space-y-4">
      <div className="bg-[#111827] border border-slate-800 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onChangeChannel('community')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer ${
              activeChannel === 'community'
                ? 'bg-blue-600 text-white'
                : 'bg-[#0B1120] border border-slate-800 text-slate-300'
            }`}
          >
            <span>커뮤니티 메시지</span>
            {communityUnread > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px]">
                {communityUnread}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onChangeChannel('market')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer ${
              activeChannel === 'market'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-[#0B1120] border border-slate-800 text-slate-300'
            }`}
          >
            <span>중고거래 메시지</span>
            {marketUnread > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px]">
                {marketUnread}
              </span>
            )}
          </button>
        </div>

        <span className="text-[11px] text-slate-400">
          {activeChannel === 'market'
            ? '중고거래 상품·직거래 전용 채팅 채널입니다.'
            : '인스타 커뮤니티 팔로우·운동 피드백 전용 DM 채널입니다.'}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[520px]">
        <div className="lg:col-span-4 bg-[#111827] border border-slate-800 rounded-2xl p-3.5 space-y-3">
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder={
              activeChannel === 'market' ? '판매자·상품명 검색...' : '코치·멤버 이름 검색...'
            }
            className="w-full px-3 py-2 rounded-xl bg-[#0B1120] border border-slate-700 text-xs text-white"
          />

          <div className="space-y-1.5">
            {channelThreads.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                현재 채널에 진행 중인 대화가 없습니다.
              </div>
            ) : (
              channelThreads.map((th) => {
                const selected = currentThread?.id === th.id;
                const lastMsg = th.messages[th.messages.length - 1];
                return (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => onSelectThread(th.id)}
                    className={`w-full text-left p-3 rounded-xl border transition cursor-pointer space-y-1 ${
                      selected
                        ? activeChannel === 'market'
                          ? 'bg-amber-500/15 border-amber-400/50'
                          : 'bg-blue-600/20 border-blue-400/50'
                        : 'bg-[#0B1120] border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-white truncate">
                        {th.partnerName}
                      </span>
                      <span className="text-[10px] text-slate-400">{lastMsg?.time || ''}</span>
                    </div>
                    <div className="text-[11px] font-bold text-cyan-300 truncate">
                      {activeChannel === 'market' ? th.itemTitle : th.contextTitle}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {lastMsg?.text || '대화를 시작해 보세요'}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="lg:col-span-8 bg-[#111827] border border-slate-800 rounded-2xl flex flex-col justify-between overflow-hidden">
          {currentThread ? (
            <>
              <div className="p-4 border-b border-slate-800 bg-[#0B1120]/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-extrabold text-white">
                    {currentThread.partnerName}{' '}
                    <span className="text-slate-400 font-normal">
                      ({currentThread.partnerHandle})
                    </span>
                  </div>
                  {activeChannel === 'market' ? (
                    <div className="text-[11px] text-amber-300 font-bold mt-0.5">
                      거래 상품: {currentThread.itemTitle} ·{' '}
                      {(currentThread.itemPrice || 0).toLocaleString()}원 ·{' '}
                      {currentThread.itemRegion}
                    </div>
                  ) : (
                    <div className="text-[11px] text-cyan-300 mt-0.5">
                      {currentThread.contextTitle}
                    </div>
                  )}
                </div>
                <span className="px-2.5 py-1 rounded-full bg-slate-800 text-[10px] font-bold text-slate-300">
                  {activeChannel === 'market' ? '안전 직거래 채팅' : '커뮤니티 DM'}
                </span>
              </div>

              <div className="flex-1 p-4 space-y-3 overflow-y-auto max-h-[340px]">
                {currentThread.messages.map((m) => {
                  const isMe = m.sender === 'me';
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[80%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed ${
                          isMe
                            ? activeChannel === 'market'
                              ? 'bg-amber-500 text-slate-950 font-semibold'
                              : 'bg-blue-600 text-white'
                            : 'bg-[#0B1120] border border-slate-800 text-slate-200'
                        }`}
                      >
                        {m.imageUrl && (
                          <img
                            src={m.imageUrl}
                            alt="첨부 이미지"
                            className="max-h-40 rounded-lg mb-1.5 object-contain"
                          />
                        )}
                        {m.text && <div>{m.text}</div>}
                      </div>
                      <span className="text-[10px] text-slate-500 mt-1">
                        {m.time} {isMe ? '· 읽음' : ''}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="p-3.5 border-t border-slate-800 space-y-2 bg-[#0B1120]/50">
                <div className="flex flex-wrap gap-1.5">
                  {quickReplies.map((qr) => (
                    <button
                      key={qr}
                      type="button"
                      onClick={() => setDraftText(qr)}
                      className="px-2.5 py-1 rounded-full bg-[#111827] border border-slate-700 text-[11px] text-slate-300 hover:border-cyan-400 cursor-pointer"
                    >
                      {qr}
                    </button>
                  ))}
                </div>

                <form onSubmit={handleSend} className="flex items-center gap-2 text-xs">
                  <label className="px-2.5 py-2 rounded-xl bg-[#111827] border border-slate-700 text-slate-300 cursor-pointer">
                    사진
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) setAttachedImageUrl(URL.createObjectURL(f));
                      }}
                      className="hidden"
                    />
                  </label>
                  <input
                    type="text"
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    placeholder={
                      activeChannel === 'market'
                        ? '중고거래 문의 메시지를 입력하세요...'
                        : '커뮤니티 DM 메시지를 입력하세요...'
                    }
                    className="flex-1 px-3 py-2 rounded-xl bg-[#111827] border border-slate-700 text-white"
                  />
                  <button
                    type="submit"
                    className={`px-4 py-2 rounded-xl font-extrabold cursor-pointer ${
                      activeChannel === 'market'
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-blue-600 text-white'
                    }`}
                  >
                    전송
                  </button>
                </form>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center p-8 text-xs text-slate-400">
              좌측에서 대화 상대를 선택하거나 커뮤니티/중고장터에서 채팅을 시작하세요.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 15. 회원가입 · 로그인 · 계정 관리 모달 (가입 시 개인 프로필 자동 생성)
// ============================================================================

function AuthModal({ open, currentUser, onClose, onLoginSuccess, onLogout, onDeleteAccount }) {
  const [authTab, setAuthTab] = useState('signup');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [primarySport, setPrimarySport] = useState('배드민턴');
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const users = readLocal(STORAGE_KEYS.USERS, []);

    if (authTab === 'signup') {
      if (!name.trim() || !email.trim() || password.length < 4) {
        setError('이름, 이메일, 비밀번호(4자 이상)를 모두 입력해 주세요.');
        return;
      }
      if (users.some((u) => u.email.toLowerCase() === email.trim().toLowerCase())) {
        setError('이미 가입된 이메일 주소입니다.');
        return;
      }
      const passwordHash = await sha256Hex(password);
      const newUser = {
        id: `usr-${Date.now()}`,
        displayName: name.trim(),
        email: email.trim(),
        passwordHash,
        primarySport,
        createdAt: formatKoreanNow()
      };
      writeLocal(STORAGE_KEYS.USERS, [...users, newUser]);
      onLoginSuccess(newUser, true);
      onClose();
    } else {
      const passwordHash = await sha256Hex(password);
      const found = users.find(
        (u) =>
          u.email.toLowerCase() === email.trim().toLowerCase() &&
          u.passwordHash === passwordHash
      );
      if (!found) {
        setError('이메일 또는 비밀번호가 일치하지 않습니다.');
        return;
      }
      onLoginSuccess(found, false);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#111827] border border-slate-800 rounded-2xl p-5 space-y-4 text-xs">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <span className="text-sm font-black text-white">SPORTIQ 계정 &amp; 자동 프로필 연동</span>
          <button type="button" onClick={onClose} className="text-slate-400 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {currentUser ? (
          <div className="space-y-3">
            <div className="p-3.5 rounded-xl bg-[#0B1120] border border-slate-800 space-y-1">
              <div className="font-extrabold text-white">{currentUser.displayName}</div>
              <div className="text-slate-400">{currentUser.email}</div>
              <div className="text-cyan-300">주 종목: {currentUser.primarySport}</div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  onLogout();
                  onClose();
                }}
                className="flex-1 py-2 rounded-xl bg-slate-800 text-white font-bold cursor-pointer"
              >
                로그아웃
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteAccount();
                  onClose();
                }}
                className="px-3 py-2 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 font-bold cursor-pointer"
              >
                계정 탈퇴
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setAuthTab('signup')}
                className={`flex-1 py-2 rounded-xl font-extrabold cursor-pointer ${
                  authTab === 'signup' ? 'bg-blue-600 text-white' : 'bg-[#0B1120] text-slate-400'
                }`}
              >
                회원가입 (프로필 자동 생성)
              </button>
              <button
                type="button"
                onClick={() => setAuthTab('login')}
                className={`flex-1 py-2 rounded-xl font-extrabold cursor-pointer ${
                  authTab === 'login' ? 'bg-blue-600 text-white' : 'bg-[#0B1120] text-slate-400'
                }`}
              >
                로그인
              </button>
            </div>

            {error && (
              <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 font-bold">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              {authTab === 'signup' && (
                <>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="이름 또는 닉네임"
                    className="w-full px-3 py-2.5 rounded-xl bg-[#0B1120] border border-slate-700 text-white"
                  />
                  <select
                    value={primarySport}
                    onChange={(e) => setPrimarySport(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#0B1120] border border-slate-700 text-white"
                  >
                    <option value="배드민턴">배드민턴</option>
                    <option value="축구">축구</option>
                    <option value="농구">농구</option>
                    <option value="야구">야구</option>
                    <option value="테니스">테니스</option>
                    <option value="골프">골프</option>
                    <option value="러닝">러닝</option>
                    <option value="웨이트 트레이닝">웨이트 트레이닝</option>
                  </select>
                </>
              )}
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="이메일 주소"
                className="w-full px-3 py-2.5 rounded-xl bg-[#0B1120] border border-slate-700 text-white"
              />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="비밀번호 (SHA-256 해시 저장)"
                className="w-full px-3 py-2.5 rounded-xl bg-[#0B1120] border border-slate-700 text-white"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold cursor-pointer"
              >
                {authTab === 'signup' ? '가입하고 개인 프로필 자동 생성' : '로그인'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 16. 메인 App 컴포넌트
// ============================================================================

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [mode, setMode] = useState('standard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'info') => {
    setToast({ id: Date.now(), message, type });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const [currentUser, setCurrentUser] = useState(() => readLocal(STORAGE_KEYS.SESSION, null));
  const [profile, setProfile] = useState(() =>
    readLocal(STORAGE_KEYS.PROFILE, {
      displayName: 'SPORTIQ 멤버',
      handle: '@sportiq_member',
      avatarText: 'S',
      primarySport: '배드민턴',
      bio: 'AI 관절·동작 분석으로 매일 자세를 교정하는 SPORTIQ 멤버입니다.'
    })
  );
  const [analyses, setAnalyses] = useState(() =>
    readLocal(STORAGE_KEYS.ANALYSES, INITIAL_ANALYSES)
  );
  const [trainingPlans, setTrainingPlans] = useState(() =>
    readLocal(STORAGE_KEYS.TRAINING, INITIAL_TRAINING_PLANS)
  );
  const [customSports, setCustomSports] = useState(() =>
    readLocal(STORAGE_KEYS.CUSTOM_SPORTS, [])
  );
  const [feedPosts, setFeedPosts] = useState(() =>
    readLocal(STORAGE_KEYS.POSTS, INITIAL_FEED_POSTS)
  );
  const [stories, setStories] = useState(() =>
    readLocal(STORAGE_KEYS.STORIES, INITIAL_STORIES)
  );
  const [followingHandles, setFollowingHandles] = useState(() =>
    readLocal(STORAGE_KEYS.FOLLOWING, ['@coach_minjun'])
  );
  const [savedPostIds, setSavedPostIds] = useState(() =>
    readLocal(STORAGE_KEYS.SAVED_POSTS, [])
  );
  const [marketItems, setMarketItems] = useState(() =>
    readLocal(STORAGE_KEYS.MARKET, INITIAL_MARKET_ITEMS)
  );
  const [dmThreads, setDmThreads] = useState(() =>
    readLocal(STORAGE_KEYS.DM_THREADS, INITIAL_DM_THREADS)
  );
  const [dmChannel, setDmChannel] = useState('community');
  const [selectedDmId, setSelectedDmId] = useState(INITIAL_DM_THREADS[0].id);
  const [blockedUsers, setBlockedUsers] = useState(() =>
    readLocal(STORAGE_KEYS.BLOCKED_USERS, [])
  );
  const [serverConfig, setServerConfig] = useState(() =>
    readLocal(STORAGE_KEYS.SERVER_CONFIG, { localAiBaseUrl: LOCAL_AI_DEFAULT_URL })
  );

  useEffect(() => {
    writeLocal(STORAGE_KEYS.PROFILE, profile);
  }, [profile]);
  useEffect(() => {
    writeLocal(STORAGE_KEYS.ANALYSES, analyses);
  }, [analyses]);
  useEffect(() => {
    writeLocal(STORAGE_KEYS.TRAINING, trainingPlans);
  }, [trainingPlans]);
  useEffect(() => {
    writeLocal(STORAGE_KEYS.CUSTOM_SPORTS, customSports);
  }, [customSports]);
  useEffect(() => {
    writeLocal(STORAGE_KEYS.POSTS, feedPosts);
  }, [feedPosts]);
  useEffect(() => {
    writeLocal(STORAGE_KEYS.STORIES, stories);
  }, [stories]);
  useEffect(() => {
    writeLocal(STORAGE_KEYS.FOLLOWING, followingHandles);
  }, [followingHandles]);
  useEffect(() => {
    writeLocal(STORAGE_KEYS.SAVED_POSTS, savedPostIds);
  }, [savedPostIds]);
  useEffect(() => {
    writeLocal(STORAGE_KEYS.MARKET, marketItems);
  }, [marketItems]);
  useEffect(() => {
    writeLocal(STORAGE_KEYS.DM_THREADS, dmThreads);
  }, [dmThreads]);
  useEffect(() => {
    writeLocal(STORAGE_KEYS.BLOCKED_USERS, blockedUsers);
  }, [blockedUsers]);
  useEffect(() => {
    writeLocal(STORAGE_KEYS.SERVER_CONFIG, serverConfig);
  }, [serverConfig]);

  useEffect(() => {
    return () => {
      disposeMediaPipePoseLandmarker();
    };
  }, []);

  const allSports = useMemo(() => [...BASE_SPORTS, ...customSports], [customSports]);

  const totalUnreadMessages = useMemo(
    () => dmThreads.reduce((sum, t) => sum + (t.unreadCount || 0), 0),
    [dmThreads]
  );

  const handleSaveAnalysisAndTraining = useCallback((analysisRecord, trainingPlan) => {
    setAnalyses((prev) => [analysisRecord, ...prev]);
    if (trainingPlan) {
      setTrainingPlans((prev) => [trainingPlan, ...prev]);
    }
  }, []);

  const handleLoginSuccess = (user, isNewSignup) => {
    setCurrentUser(user);
    writeLocal(STORAGE_KEYS.SESSION, user);
    if (isNewSignup) {
      const autoProfile = {
        displayName: user.displayName,
        handle: buildHandleFromName(user.displayName, user.email),
        avatarText: (user.displayName || 'S').trim().slice(0, 1),
        primarySport: user.primarySport || '배드민턴',
        bio: `${user.primarySport || '스포츠'} 동작 분석과 꾸준한 개선 훈련을 기록하는 SPORTIQ 멤버입니다.`
      };
      setProfile(autoProfile);
      showToast(
        `${user.displayName}님 환영합니다! 커뮤니티 개인 프로필(${autoProfile.handle})이 자동 생성되었습니다.`,
        'success'
      );
    } else {
      showToast(`${user.displayName}님으로 로그인되었습니다.`, 'success');
    }
  };

  const handleStartCommunityDm = ({
    partnerName,
    partnerHandle,
    partnerSport,
    avatarText,
    contextTitle
  }) => {
    const existing = dmThreads.find(
      (t) => t.channel === 'community' && t.partnerHandle === partnerHandle
    );
    if (existing) {
      setDmChannel('community');
      setSelectedDmId(existing.id);
      setActiveTab('messages');
      return;
    }
    const created = {
      id: `dm-comm-${Date.now()}`,
      channel: 'community',
      partnerName,
      partnerHandle,
      partnerSport,
      avatarText,
      unreadCount: 0,
      contextTitle,
      messages: [
        {
          id: `msg-${Date.now()}`,
          sender: 'partner',
          text: `${partnerName}님과의 커뮤니티 DM 채널이 열렸습니다.`,
          time: formatKoreanNow().slice(11)
        }
      ]
    };
    setDmThreads((prev) => [created, ...prev]);
    setDmChannel('community');
    setSelectedDmId(created.id);
    setActiveTab('messages');
  };

  const handleStartTradeChat = (item) => {
    const existing = dmThreads.find((t) => t.channel === 'market' && t.itemId === item.id);
    if (existing) {
      setDmChannel('market');
      setSelectedDmId(existing.id);
      setActiveTab('messages');
      return;
    }
    const created = {
      id: `dm-mkt-${Date.now()}`,
      channel: 'market',
      partnerName: item.sellerName,
      partnerHandle: item.sellerHandle,
      partnerSport: item.sportName,
      avatarText: item.sellerName.slice(0, 1),
      unreadCount: 0,
      itemId: item.id,
      itemTitle: item.title,
      itemPrice: item.price,
      itemRegion: item.region,
      mannerTemp: item.mannerTemp,
      messages: [
        {
          id: `msg-${Date.now()}`,
          sender: 'partner',
          text: `[${item.title}] 중고거래 채팅방입니다. 직거래 장소와 시간을 편하게 문의해 주세요.`,
          time: formatKoreanNow().slice(11)
        }
      ]
    };
    setDmThreads((prev) => [created, ...prev]);
    setDmChannel('market');
    setSelectedDmId(created.id);
    setActiveTab('messages');
  };

  const navGroups = [
    {
      title: 'AI 분석 플랫폼',
      items: [
        { id: 'dashboard', label: '대시보드 (홈)', icon: Activity },
        { id: 'new', label: '새 운동 분석', icon: PlusSquare },
        {
          id: 'training',
          label: '훈련',
          icon: GraduationCap,
          badge: trainingPlans.length > 0 ? trainingPlans.length : null
        },
        { id: 'live', label: '라이브 코칭', icon: Radio },
        { id: 'rehab', label: '재활 운동 코칭', icon: HeartPulse },
        { id: 'wearables', label: '웨어러블 연동', icon: Watch },
        { id: 'records', label: '분석 기록', icon: History },
        { id: 'stats', label: '운동 통계', icon: TrendingUp },
        { id: 'recommend', label: 'AI 추천 분석', icon: Sparkles },
        { id: 'sports', label: '스포츠 종목 관리', icon: Target }
      ]
    },
    {
      title: '커뮤니티 · 소셜',
      items: [
        { id: 'feed', label: '커뮤니티 (인스타)', icon: LayoutGrid, badge: feedPosts.length },
        { id: 'market', label: '장터 (중고거래)', icon: ShoppingBag, badge: marketItems.length },
        {
          id: 'messages',
          label: '메시지',
          icon: MessageCircle,
          badge: totalUnreadMessages > 0 ? totalUnreadMessages : null
        }
      ]
    },
    {
      title: '시스템',
      items: [{ id: 'settings', label: '설정 & 배포 센터', icon: Settings }]
    }
  ];

  const headerMeta = {
    dashboard: {
      title: '대시보드',
      subtitle: 'MediaPipe 관절 인식 + 로컬 ONNX 하이브리드 분석 & 자동 개선 훈련 허브'
    },
    new: {
      title: '새 운동 분석',
      subtitle: '실제 운동 영상 업로드 · 관절 좌표 추출 · 개인별 개선 훈련 자동 생성'
    },
    training: {
      title: '훈련 (개선 훈련 보관함)',
      subtitle: 'AI 분석 및 재활 코칭에서 도출된 일시·종목별 맞춤 개선 훈련 관리'
    },
    live: {
      title: '라이브 코칭',
      subtitle: '실시간 웹캠 자세 인식 및 전신 관절 추적'
    },
    rehab: {
      title: '재활 운동 코칭',
      subtitle: '실시간 카메라 자세 검증 · 재활 동작 정확도 판정 및 단계별 진행 방향 AI 코칭'
    },
    wearables: {
      title: '웨어러블 연동',
      subtitle: 'Web Bluetooth 심박 센서 실제 연결 및 데이터 수신'
    },
    records: {
      title: '분석 기록 & 비교',
      subtitle: '과거·현재 분석 기록 나란히 비교 및 촬영 조건 점검'
    },
    stats: {
      title: '운동 통계',
      subtitle: '실측 기반 점수 추세 및 성장 리포트'
    },
    recommend: {
      title: 'AI 추천 분석',
      subtitle: '개인별 누적 분석 데이터 기반 다음 촬영 우선순위 제안'
    },
    sports: {
      title: '스포츠 종목 관리',
      subtitle: '기본 종목 및 사용자 정의 종목 평가 기준 관리'
    },
    feed: {
      title: '커뮤니티 (인스타)',
      subtitle: '스토리 · 피드 · 자동 생성된 개인 프로필 · 코치·크루 팔로우'
    },
    market: {
      title: '장터 (중고거래)',
      subtitle: '스포츠 용품 지역 직거래 · 안전 필터 · 신고 및 차단'
    },
    messages: {
      title: '메시지',
      subtitle: '커뮤니티 메시지 & 중고거래 메시지 분리 운영 채널'
    },
    settings: {
      title: '설정 & 배포 센터',
      subtitle: '로컬 Python AI 서버(127.0.0.1:8765) 연결 진단 및 IndexedDB 저장소'
    }
  };

  const currentHeader = headerMeta[activeTab] || headerMeta.dashboard;

  return (
    <div className="min-h-screen bg-[#060B14] text-slate-100 flex flex-col md:flex-row font-sans">
      <aside className="hidden md:flex md:flex-col w-64 sticky top-0 h-screen bg-[#0B1120] border-r border-slate-800/90 shrink-0 z-30">
        <button
          type="button"
          onClick={() => setActiveTab('dashboard')}
          className="h-16 px-5 border-b border-slate-800/80 flex items-center gap-2.5 text-left cursor-pointer"
        >
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 to-cyan-400 flex items-center justify-center shadow-lg shadow-blue-900/40 shrink-0">
            <Activity className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="text-base font-black tracking-tight text-white">SPORTIQ</div>
            <div className="text-[10px] text-cyan-400 font-semibold">AI Sports Analytics</div>
          </div>
        </button>

        <nav className="flex-1 overflow-y-auto p-3 space-y-5">
          {navGroups.map((group) => (
            <div key={group.title} className="space-y-1">
              <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {group.title}
              </div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                      isActive
                        ? 'bg-blue-600 text-white shadow-md shadow-blue-950/50'
                        : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge !== null && item.badge !== undefined && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                          item.id === 'messages'
                            ? 'bg-rose-500 text-white'
                            : isActive
                            ? 'bg-white/20 text-white'
                            : 'bg-slate-800 text-cyan-300'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-slate-800/80 space-y-2">
          <button
            type="button"
            onClick={() => setAuthOpen(true)}
            className="w-full py-2.5 px-3 rounded-xl bg-[#111827] hover:bg-slate-800 border border-slate-700 text-xs font-bold flex items-center justify-between gap-2 cursor-pointer"
          >
            <span className="truncate text-white">
              {currentUser ? currentUser.displayName : '로그인 / 회원가입'}
            </span>
            <span className="text-[10px] text-cyan-300 shrink-0">
              {currentUser ? '계정관리' : '자동프로필'}
            </span>
          </button>
        </div>
      </aside>

      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex">
          <div className="w-72 bg-[#0B1120] border-r border-slate-800 h-full flex flex-col p-4 overflow-y-auto space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <span className="text-base font-black text-white">SPORTIQ 메뉴</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {navGroups.map((group) => (
              <div key={group.title} className="space-y-1">
                <div className="px-2 text-[10px] font-bold text-slate-500 uppercase">
                  {group.title}
                </div>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold ${
                        activeTab === item.id
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="w-4 h-4" />
                        <span>{item.label}</span>
                      </span>
                      {item.badge ? (
                        <span className="text-[10px] font-mono">{item.badge}</span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-[#0B1120]/90 backdrop-blur-md border-b border-slate-800/90 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-2 rounded-xl bg-[#111827] border border-slate-800 text-slate-300"
              aria-label="메뉴 열기"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-white truncate">
                {currentHeader.title}
              </div>
              <div className="hidden sm:block text-[11px] text-slate-400 truncate">
                {currentHeader.subtitle}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="flex items-center p-1 rounded-xl bg-[#060B14] border border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setMode('standard')}
                className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer ${
                  mode === 'standard'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                일반 모드
              </button>
              <button
                type="button"
                onClick={() => setMode('expert')}
                className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer ${
                  mode === 'expert'
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                전문 모드
              </button>
            </div>

            <button
              type="button"
              onClick={() => setActiveTab('new')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold cursor-pointer"
            >
              <PlusSquare className="w-4 h-4" />
              <span>새 분석</span>
            </button>

            <button
              type="button"
              onClick={() => setAuthOpen(true)}
              className="md:hidden p-2 rounded-xl bg-[#111827] border border-slate-800 text-cyan-300"
              aria-label="계정"
            >
              <LogIn className="w-4 h-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
          {activeTab === 'dashboard' && (
            <DashboardView
              analyses={analyses}
              trainingPlans={trainingPlans}
              feedPosts={feedPosts}
              marketItems={marketItems}
              profile={profile}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'new' && (
            <NewAnalysisTab
              mode={mode}
              allSports={allSports}
              localAiBaseUrl={serverConfig.localAiBaseUrl || LOCAL_AI_DEFAULT_URL}
              onSaveAnalysisAndTraining={handleSaveAnalysisAndTraining}
              onNavigate={setActiveTab}
              showToast={showToast}
            />
          )}

          {activeTab === 'training' && (
            <TrainingTab
              trainingPlans={trainingPlans}
              onToggleDrill={(planId, drillId) =>
                setTrainingPlans((prev) =>
                  prev.map((p) =>
                    p.id === planId
                      ? {
                          ...p,
                          drills: p.drills.map((d) =>
                            d.id === drillId ? { ...d, done: !d.done } : d
                          )
                        }
                      : p
                  )
                )
              }
              onAddManualPlan={(plan) => {
                setTrainingPlans((prev) => [plan, ...prev]);
                showToast('새 개선 훈련이 저장되었습니다.', 'success');
              }}
              onDeletePlan={(planId) => {
                setTrainingPlans((prev) => prev.filter((p) => p.id !== planId));
                showToast('훈련 항목이 삭제되었습니다.', 'info');
              }}
            />
          )}

          {activeTab === 'rehab' && (
            <RehabCoachingTab
              mode={mode}
              onSaveAnalysisAndTraining={handleSaveAnalysisAndTraining}
              onNavigate={setActiveTab}
              showToast={showToast}
            />
          )}

          {activeTab === 'feed' && (
            <CommunityFeedTab
              posts={feedPosts}
              stories={stories}
              profile={profile}
              followingHandles={followingHandles}
              savedPostIds={savedPostIds}
              blockedUsers={blockedUsers}
              onToggleLike={(postId) =>
                setFeedPosts((prev) =>
                  prev.map((p) =>
                    p.id === postId
                      ? {
                          ...p,
                          likedByMe: !p.likedByMe,
                          likes: p.likedByMe ? Math.max(0, p.likes - 1) : p.likes + 1
                        }
                      : p
                  )
                )
              }
              onAddComment={(postId, text) =>
                setFeedPosts((prev) =>
                  prev.map((p) =>
                    p.id === postId
                      ? {
                          ...p,
                          comments: [
                            ...(p.comments || []),
                            { id: `c-${Date.now()}`, author: profile.displayName, text }
                          ]
                        }
                      : p
                  )
                )
              }
              onCreatePost={(post) => setFeedPosts((prev) => [post, ...prev])}
              onEditPost={(postId, caption) =>
                setFeedPosts((prev) =>
                  prev.map((p) => (p.id === postId ? { ...p, caption } : p))
                )
              }
              onDeletePost={(postId) => {
                setFeedPosts((prev) => prev.filter((p) => p.id !== postId));
                showToast('게시물이 삭제되었습니다.', 'info');
              }}
              onAddStory={(st) => setStories((prev) => [st, ...prev])}
              onToggleFollow={(handle) =>
                setFollowingHandles((prev) =>
                  prev.includes(handle) ? prev.filter((h) => h !== handle) : [...prev, handle]
                )
              }
              onToggleSavePost={(postId) =>
                setSavedPostIds((prev) =>
                  prev.includes(postId) ? prev.filter((id) => id !== postId) : [...prev, postId]
                )
              }
              onEditProfile={setProfile}
              onReportContent={(targetType, targetId, targetName) => {
                const reports = readLocal(STORAGE_KEYS.REPORTS, []);
                writeLocal(STORAGE_KEYS.REPORTS, [
                  ...reports,
                  {
                    id: `rep-${Date.now()}`,
                    targetType,
                    targetId,
                    targetName,
                    at: formatKoreanNow()
                  }
                ]);
                showToast(`${targetName}님의 콘텐츠가 신고 접수되었습니다.`, 'info');
              }}
              onBlockUser={(handle, name) => {
                setBlockedUsers((prev) => (prev.includes(handle) ? prev : [...prev, handle]));
                showToast(`${name}(${handle})님이 차단되었습니다.`, 'info');
              }}
              onStartCommunityDm={handleStartCommunityDm}
              showToast={showToast}
            />
          )}

          {activeTab === 'market' && (
            <MarketTab
              items={marketItems}
              profile={profile}
              blockedUsers={blockedUsers}
              onCreateItem={(item) => setMarketItems((prev) => [item, ...prev])}
              onUpdateItemStatus={(id, status) =>
                setMarketItems((prev) =>
                  prev.map((it) => (it.id === id ? { ...it, status } : it))
                )
              }
              onDeleteItem={(id) => {
                setMarketItems((prev) => prev.filter((it) => it.id !== id));
                showToast('중고거래 매물이 삭제되었습니다.', 'info');
              }}
              onReportContent={(targetType, targetId, targetName) => {
                const reports = readLocal(STORAGE_KEYS.REPORTS, []);
                writeLocal(STORAGE_KEYS.REPORTS, [
                  ...reports,
                  {
                    id: `rep-${Date.now()}`,
                    targetType,
                    targetId,
                    targetName,
                    at: formatKoreanNow()
                  }
                ]);
                showToast(`${targetName}님의 매물이 신고 접수되었습니다.`, 'info');
              }}
              onBlockUser={(handle, name) => {
                setBlockedUsers((prev) => (prev.includes(handle) ? prev : [...prev, handle]));
                showToast(`${name}(${handle})님이 차단되었습니다.`, 'info');
              }}
              onStartTradeChat={handleStartTradeChat}
              showToast={showToast}
            />
          )}

          {activeTab === 'messages' && (
            <MessagesTab
              threads={dmThreads}
              activeChannel={dmChannel}
              selectedThreadId={selectedDmId}
              onChangeChannel={(ch) => {
                setDmChannel(ch);
                const first = dmThreads.find((t) => t.channel === ch);
                if (first) setSelectedDmId(first.id);
              }}
              onSelectThread={(id) => {
                setSelectedDmId(id);
                setDmThreads((prev) =>
                  prev.map((t) => (t.id === id ? { ...t, unreadCount: 0 } : t))
                );
              }}
              onSendMessage={(threadId, text, imageUrl) =>
                setDmThreads((prev) =>
                  prev.map((t) =>
                    t.id === threadId
                      ? {
                          ...t,
                          messages: [
                            ...t.messages,
                            {
                              id: `m-${Date.now()}`,
                              sender: 'me',
                              text,
                              imageUrl,
                              time: formatKoreanNow().slice(11)
                            }
                          ]
                        }
                      : t
                  )
                )
              }
            />
          )}

          {activeTab !== 'dashboard' &&
            activeTab !== 'new' &&
            activeTab !== 'training' &&
            activeTab !== 'rehab' &&
            activeTab !== 'feed' &&
            activeTab !== 'market' &&
            activeTab !== 'messages' && (
              <SecondaryModules
                activeTab={activeTab}
                analyses={analyses}
                trainingPlans={trainingPlans}
                allSports={allSports}
                onAddCustomSport={(sp) => {
                  setCustomSports((prev) => [...prev, sp]);
                  showToast(`${sp.name} 종목이 추가되었습니다.`, 'success');
                }}
                onDeleteCustomSport={(id) => {
                  setCustomSports((prev) => prev.filter((s) => s.id !== id));
                  showToast('커스텀 종목이 삭제되었습니다.', 'info');
                }}
                serverConfig={serverConfig}
                onUpdateServerConfig={setServerConfig}
                onNavigate={setActiveTab}
                showToast={showToast}
              />
            )}
        </main>
      </div>

      <AuthModal
        open={authOpen}
        currentUser={currentUser}
        onClose={() => setAuthOpen(false)}
        onLoginSuccess={handleLoginSuccess}
        onLogout={() => {
          setCurrentUser(null);
          writeLocal(STORAGE_KEYS.SESSION, null);
          showToast('로그아웃되었습니다.', 'info');
        }}
        onDeleteAccount={() => {
          if (currentUser) {
            const users = readLocal(STORAGE_KEYS.USERS, []).filter(
              (u) => u.id !== currentUser.id
            );
            writeLocal(STORAGE_KEYS.USERS, users);
          }
          setCurrentUser(null);
          writeLocal(STORAGE_KEYS.SESSION, null);
          showToast('계정 및 인증 정보가 삭제되었습니다.', 'info');
        }}
      />

      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl border text-xs font-extrabold shadow-xl ${
            toast.type === 'error'
              ? 'bg-rose-950/95 border-rose-500/60 text-rose-100'
              : toast.type === 'success'
              ? 'bg-emerald-950/95 border-emerald-500/60 text-emerald-100'
              : 'bg-slate-900/95 border-cyan-500/50 text-cyan-100'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}