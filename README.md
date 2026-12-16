# SPORTIQ

AI 기반 스포츠 동작 분석 및 훈련 지원 웹 애플리케이션입니다.

## 기술 구성
- React 18, Vite, Tailwind CSS 4
- 브라우저 MediaPipe Pose Landmarker 연동 코드
- 선택형 로컬 AI 서버 기본 주소: `http://127.0.0.1:8765`

> 초기 분석 기록·점수·훈련 데이터 중 일부는 데모용입니다. 실제 AI 분석 결과와 구분해야 합니다. 현재 저장소만으로 서버 계정, 다중 사용자 동기화, 결제 기능은 제공되지 않습니다.

## 로컬 실행
Node.js 20 이상 권장.
```bash
npm install
npm run dev
```

## 프로덕션 빌드
```bash
npm run build
npm run preview
```
빌드 결과는 `dist/`에 생성됩니다.

## GitHub Pages
배포 주소: https://cgs25220-ctrl.github.io/MOV1/
1. Settings → Pages에서 Source를 **GitHub Actions**로 설정합니다.
2. main에 push하거나 Actions에서 배포 워크플로를 실행합니다.
3. Actions의 빌드 및 배포 결과를 확인합니다.

## 로컬 AI 서버
객체 탐지 기능은 기본적으로 `http://127.0.0.1:8765`에 연결합니다. 호환되는 FastAPI 서버가 별도로 실행되지 않으면 해당 기능은 사용할 수 없습니다. 브라우저 포즈 추정과 로컬 서버 객체 탐지는 별도 처리 경로입니다.

## 보안 및 개인정보
LocalStorage와 IndexedDB는 브라우저·기기별 저장소입니다. 브라우저 저장소 기반 로그인은 실제 서버 계정 시스템이 아닙니다. 실제 서비스 공개 전 서버 측 인증, 비밀번호 전용 KDF, 권한 검사, 업로드 검증, 개인정보 처리·삭제 정책을 구현하고 검토해야 합니다.

## 개발 단계
현재는 실행·배포 기반 구성 단계입니다. 분석 정확도, 장비 인식, 실시간 코칭, 로컬 서버 연결 및 모바일 호환성은 별도 테스트가 필요합니다.