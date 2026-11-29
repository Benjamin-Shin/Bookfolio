# Bookfolio DB migrations

대상은 SoundValue 프로젝트의 `bookfolio` 스키마입니다. 원본 Bookfolio DB와 중앙 EnjoySSO DB는 변경하지 않습니다.

- `migrations/0001`~`0047`은 bookfolio 기준으로 변환했고 이미 적용된 기준선으로 등록합니다. 과거 SQL을 재실행하지 않습니다.
- 다음 변경은 `0048_설명.sql`처럼 새 파일로 추가합니다. 이미 적용한 파일은 수정하지 않습니다.
- `pnpm db:status`: 체크섬과 미적용 파일 확인
- `pnpm db-push`: bookfolio 전용 이력으로 새 파일만 트랜잭션 적용
- `supabase db push`를 직접 실행하지 마세요. 공유 프로젝트의 전역 마이그레이션 이력과 번호가 충돌할 수 있습니다.
- 도구는 기존 CLI 로그인을 사용합니다. Python 외부 패키지나 DB 비밀번호는 필요 없습니다.
- 중앙 Auth 가입 트리거와 구형 auth.uid() 정책은 제거했습니다. 앱은 서버에서 SSO와 서비스 권한을 확인한 뒤 bookfolio를 조회합니다.
- Exposed schemas에 bookfolio가 포함되어도 anon/authenticated는 스키마 접근 권한이 없습니다. 서버의 Service Role 키만 사용합니다.
- DB 환경변수는 root `.env`, `apps/web/.env`, `apps/web/.env.local`에 SoundValue 값을 넣었습니다. 중앙 SSO용 `ENJOY_SSO_*`는 별도 프로젝트 설정입니다.
- Vercel 원격 환경변수와 배포는 별도이며 이번 로컬 전환으로 자동 변경되지 않습니다.
