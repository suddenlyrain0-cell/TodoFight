# Check Point MVP

친구와 같은 방에서 투두를 만들고, 진행도를 대략 확인하고, 채팅/시스템 로그/상점까지 테스트할 수 있는 기본 MVP입니다.

## 기술 스택

- Next.js App Router
- TypeScript
- Firebase Authentication: Anonymous Auth
- Firebase Firestore
- Vercel 배포

## 실행 방법

```bash
npm install
cp .env.example .env.local
npm run dev
```

`.env.local`에 Firebase Web App 설정값을 넣으세요.

## Firebase에서 켜야 하는 것

1. Authentication → Sign-in method → Anonymous 활성화
2. Firestore Database 생성
3. Firestore Rules에 `firestore.rules` 내용 적용
4. Project Settings → Web App 생성 후 `.env.local` 값 복사

## 현재 구현된 기능

- 이름 입력
- 방 이름 + 비밀번호 기반 방 생성/입장
- 오늘의 투두 추가
- 내 투두 체크
- 룸 멤버 스토리형 진행도 표시
- 친구 투두 목록 보기, 체크 여부는 숨김
- 채팅
- 50%, 100% 달성 시 시스템 메시지
- 상점 아이템 구매/사용 시 포인트 차감 + 시스템 메시지

## 아직 서버/스케줄러로 추가해야 하는 기능

- 자정 전날 결과 정산
- 방 1위 보상
- 100% 보너스
- 50% 이하 / 0% 패널티
- 포인트 0일 때 방 추방
- 스트릭 정산 및 방어권 팝업
- 아이템 실제 효과 적용
- Firebase Cloud Messaging 웹 푸시

이 기능들은 Firebase Cloud Functions 또는 Vercel Cron + API Route로 붙이는 것을 추천합니다.
