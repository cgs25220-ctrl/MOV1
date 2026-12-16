# SPORTIQ

AI 기반 스포츠 동작 분석 및 훈련 지원 웹 애플리케이션입니다.

## 기술 구성
- React 18, Vite, Tailwind CSS 4
- 브라우저 MediaPipe Pose Landmarker 연동 코드
- 선택형 로컬 AI 서버 기본 주소: `http://127.0.0.1:8765`

> 초기 분석 기록·점수·훈련 데이터 중 일부는 데모용입니다. 실제 AI 분석 결과와 구분해야 합니다. 현재 저장소만으로 서버 계정, 다중 사용자 동기화, 결제 기능은 제공되지 않습니다.

## 로컬 실행
Node.js 22 이상 권장.
```bash
npm install
npm run dev
```

## 프로덕션 빌드
```bash
npm run typecheck
npm run build
npm run preview
```
빌드 결과는 `dist/`에 생성됩니다.

## 브라우저 스모크 테스트
Chromium 브라우저 테스트를 실행하려면:
```bash
npx playwright install chromium
npm run test:e2e
```
테스트는 Vite 프로덕션 프리뷰를 열고 데스크톱 화면의 첫 렌더링, 일반/전문 모드 전환, 새 분석 화면 이동, 같은 출처 리소스 오류 및 초기 브라우저 런타임 오류를 확인합니다. 320~1440px 화면 너비에서 가로 넘침을 검사하고 모바일 메뉴 이동도 확인합니다. 기본 CI는 Chromium을 검사하며, 별도 교차 브라우저 워크플로는 Pixel 5 프로파일의 Android Chrome과 iPhone 13 프로파일의 WebKit(Safari 엔진)을 추가 검사합니다. 이는 실제 iPhone/Android 기기 테스트나 실제 영상 분석 정확도·외부 MediaPipe 모델 다운로드 검증을 대체하지 않습니다.

## GitHub Pages
배포 주소: https://cgs25220-ctrl.github.io/MOV1/
1. Settings → Pages에서 Source를 **GitHub Actions**로 설정합니다.
2. main에 push하거나 Actions에서 배포 워크플로를 실행합니다.
3. Actions의 빌드 및 배포 결과를 확인합니다.

## 로컬 AI 서버
객체 탐지 클라이언트는 기본적으로 `http://127.0.0.1:8765`에 연결합니다. 이 저장소에는 아직 완성된 실행용 FastAPI 서버와 ONNX 가중치가 포함되어 있지 않으므로, 별도 호환 서버와 검증된 모델이 준비되기 전까지 객체 탐지는 사용할 수 없습니다. 브라우저 MediaPipe 포즈 추정은 별도 경로이며, 로컬 객체 탐지 연결 실패 시에도 포즈 분석 결과를 구분해 표시합니다.

## 보안 및 개인정보
LocalStorage와 IndexedDB는 브라우저·기기별 저장소입니다. 브라우저 저장소 기반 로그인은 실제 서버 계정 시스템이 아닙니다. 실제 서비스 공개 전 서버 측 인증, 비밀번호 전용 KDF, 권한 검사, 업로드 검증, 개인정보 처리·삭제 정책을 구현하고 검토해야 합니다.

## 개발 단계
현재는 실행·배포 기반 구성 단계입니다. 분석 정확도, 장비 인식, 실시간 코칭, 로컬 서버 연결 및 모바일 호환성은 별도 테스트가 필요합니다.

## 배포 전 확인 범위
- Pull Request에서는 TypeScript 검사, Vite 프로덕션 빌드, GitHub Pages 산출물 경로 검사를 자동 실행하며, 검증 성공 전에는 main 배포가 진행되지 않습니다.
- GitHub Pages는 정적 프런트엔드 호스팅입니다. 브라우저에서 실행되는 분석 기능과 별도 로컬 AI 서버 기능은 구분됩니다.
- `127.0.0.1`은 사이트 방문자 각자의 기기를 가리킵니다. 따라서 방문자 모두가 SPORTIQ의 로컬 AI 서버를 공유하는 구조가 아닙니다.
- 공개 서비스로 운영하려면 별도 HTTPS API 서버, 인증·데이터베이스, 업로드 저장소, 개인정보·보안 정책 및 실제 사용자 테스트가 추가로 필요합니다.
