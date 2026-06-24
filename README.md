# MarkPage

Markdown 파일을 책처럼 나눠 읽고, 하이라이트와 독서 기록을 남기는 데스크톱 우선 Markdown 리더입니다.

원본 Markdown 파일은 서버에 업로드하지 않고 브라우저의 IndexedDB에 저장합니다. 서버에는 로그인 사용자 기준의 문서 메타데이터, 읽은 페이지, 하이라이트 범위, 동기화 큐만 저장합니다.

## 주요 기능

- `.md`, `.markdown` 파일 업로드 또는 Markdown 원문 붙여넣기
- 화면 높이와 글자 크기에 맞춘 페이지 단위 보기
- 스크롤 보기/페이지 보기 전환
- 문서별 최근 읽은 위치 저장
- 색상 하이라이트, 북마크, 전역/문서별 노트
- 문서 제목과 그룹 이름 편집
- 로컬 계정 모드와 Google/GitHub OAuth 로그인 모드
- 오프라인 중 발생한 읽기 위치/하이라이트 변경 동기화 큐
- 한국어/영어 UI, 테마와 글자 크기 설정

## 기술 스택

| 구분 | 기술 |
| --- | --- |
| Framework | Next.js 14, React 18, TypeScript |
| UI | Emotion, Framer Motion, Lucide React |
| Markdown | `react-markdown`, `remark-gfm`, `unified` |
| Auth | NextAuth v4, Google/GitHub OAuth |
| Database | PostgreSQL |
| ORM | Prisma 6 |
| Test | Vitest |

## 실행 방법

### 1. 설치

```bash
npm install
```

### 2. 환경 변수 설정

```bash
cp .env.example .env
```

필수 값:

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/markpage?schema=public"
NEXTAUTH_URL="http://localhost:3000"
NEXTAUTH_SECRET="replace-with-a-random-secret"
```

OAuth 로그인을 사용하려면 아래 값 중 하나 이상을 채웁니다.

```env
GOOGLE_CLIENT_ID=""
GOOGLE_CLIENT_SECRET=""
GITHUB_ID=""
GITHUB_SECRET=""
```

OAuth 값을 비워도 브라우저 `localStorage` 기반 로컬 계정으로 앱을 사용할 수 있습니다.

### 3. Prisma 준비

```bash
npm run prisma:generate
npm run prisma:migrate
```

### 4. 개발 서버 실행

```bash
npm run dev
```

브라우저에서 `http://localhost:3000`을 엽니다.

## 주요 스크립트

| 명령어 | 설명 |
| --- | --- |
| `npm run dev` | 개발 서버 실행 |
| `npm run build` | 프로덕션 빌드 |
| `npm run start` | 빌드 결과 실행 |
| `npm run lint` | Next.js lint 실행 |
| `npm run typecheck` | TypeScript 타입 검사 |
| `npm run test` | Vitest 테스트 실행 |
| `npm run prisma:generate` | Prisma Client 생성 |
| `npm run prisma:migrate` | 로컬 마이그레이션 실행 |

## 저장 정책

- Markdown 원문: 브라우저 IndexedDB에 저장
- 최근 문서/설정/노트/북마크: 브라우저 저장소에 저장
- 로그인 사용자 문서 메타데이터: PostgreSQL에 저장
- 하이라이트: 로그인 상태에서는 DB에 저장, 오프라인 실패 시 동기화 큐에 적재
- 서버에는 원본 Markdown 본문을 저장하지 않습니다.

## 프로젝트 구조

```text
markpage/
├─ src/app/
│  ├─ api/                    # 문서, 히스토리, 하이라이트, 동기화 API
│  ├─ layout.tsx
│  └─ page.tsx
├─ src/components/            # 홈, 뷰어, 도구 패널, 설정/노트 Drawer
├─ src/lib/
│  ├─ auth.ts                 # NextAuth 설정
│  ├─ api/session.ts          # 서버 API 인증 확인
│  ├─ client/                 # IndexedDB/localStorage 저장소와 동기화 큐
│  ├─ highlights/             # DOM Range 직렬화
│  └─ markdown/               # Markdown 파싱과 페이지네이션
├─ prisma/schema.prisma       # User, Document, Highlight, ReadingHistory 모델
└─ README.md
```

## 배포 메모

- 운영 환경에서는 `NEXTAUTH_URL`, `NEXTAUTH_SECRET`, `DATABASE_URL`을 배포 주소와 DB에 맞게 설정합니다.
- OAuth 콜백 URL은 배포 도메인의 `/api/auth/callback/google` 또는 `/api/auth/callback/github`로 등록합니다.
- 파일 원문이 브라우저에만 있으므로 다른 기기에서 최근 문서를 열 때는 Markdown 파일을 다시 선택해야 합니다.
