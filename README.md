# 컵콜 (CupCall)

팀(공간)별로 쓰는 회의 도구. 해외에 있는 멤버와도 같은 방에서 안건을 정리하고 결정하는 것이 목표.

| 단계 | 내용 | 상태 |
|---|---|---|
| 1 | 공간·초대·안건 게시판·회의 일정 | ✅ 구현 |
| 2 | 영상통화(LiveKit) + 배경 흐림/가상 배경 | 예정 |
| 3 | 자동 회의록 (방장 선택, 브라우저 음성인식, Claude 요약 API/복사 두 방식) | 예정 |
| 4 | 2D 가상 회의실 + 캐릭터 | 예정 |
| 5 | 재미 필터 · 캐릭터로 대신 나오기 | 예정 |
| 6 | 배포 · PWA | 예정 |

## 처음 설정

1. **Supabase 프로젝트 만들기** — https://supabase.com/dashboard (무료)
2. **DB 만들기** — SQL Editor 에 `supabase/migrations/0001_workspaces_board.sql` 전체를 붙여 넣고 Run.
3. **관리자 등록** (공간을 만들 수 있는 사람) — SQL Editor 에서:
   ```sql
   insert into public.app_admins(email) values ('내이메일@example.com');
   ```
4. **로그인 설정** — Authentication 메뉴에서
   - URL Configuration: Site URL 에 `http://localhost:3000`, Redirect URLs 에 `http://localhost:3000/auth/**` 추가 (배포하면 배포 주소도 추가)
   - **메일 서버(SMTP)**: Supabase 기본 메일은 조직 멤버에게만 가므로 외부 사람에게 보내려면 직접 연결해야 한다. 지금은 Resend 를 쓴다.
     - Resend 에 발송 도메인(예: `myoung.world`)을 추가하고, 안내하는 DKIM·SPF·DMARC 레코드를 DNS(Cloudflare)에 넣어 Verified 상태로 만든다.
     - Resend > API keys 에서 Sending access 키를 만든다.
     - Supabase > Authentication > Emails > SMTP Settings: 켜고, 보내는 주소 `no-reply@myoung.world`, 이름 `컵콜`, host `smtp.resend.com`, port `465`, user `resend`, password 에 Resend 키.
   - **메일 템플릿**: Emails > Templates 의 "Magic link or OTP" 와 "Confirm sign up" 에 `supabase/templates/magic-link.html` 본문(맨 위 주석 두 줄 제외)을 붙여 넣고, 제목은 `[컵콜] 로그인 링크와 코드를 보내드려요`. 메일에 버튼과 6자리 코드(`{{ .Token }}`)가 함께 가서, 링크가 다른 브라우저로 열려도 코드로 로그인할 수 있다.
5. **영상 회의 (LiveKit Cloud)** — https://cloud.livekit.io 에서 프로젝트를 만들고 Settings > API keys 에서 **Create key**. Secret 은 만들 때 한 번만 보이므로 그때 바로 `.env.local` 의 `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` 에 넣는다.
   - 혼자 여러 명 통화를 시험하려면 개발 모드에서 `/dev/guest?ws=<공간id>&m=<회의id>` 를 다른 브라우저로 열면 "손님"으로 들어간다 (배포 환경에서는 404).
6. **회의록 (3단계)** — `openssl rand -base64 32` 로 만든 값을 `SECRETS_KEY` 로 `.env.local`·`.dev.vars`·Cloudflare Secrets 에 넣는다. 사용자가 등록하는 Anthropic API 키를 이 키로 암호화한다. 키를 바꾸면 이미 등록된 API 키는 풀리지 않으니 다시 등록해야 한다.
   - DB: `supabase/migrations/0003_minutes.sql` 실행.
   - 회의 중 방장이 "⏺ 회의록 기록"을 켜면 각자 브라우저(PC 크롬 권장)가 자기 목소리를 받아 적는다. 회의 페이지 > 📝 회의록 에서 API 자동 정리 또는 claude.ai 붙여넣기로 정리한다.
7. **환경 변수** — `.env.example` 을 `.env.local` 로 복사하고 Project Settings > API 의 URL 과 publishable key 를 채운다.
8. 실행
   ```bash
   npm install
   npm run dev
   ```

## 쓰는 법

- 관리자가 첫 화면에서 공간을 만든다 → **멤버** 탭에서 초대 링크를 만들어 보낸다 (만료 기간·인원 제한 선택).
- **안건 게시판**: 회의 전에 주제를 올리고, 댓글 또는 "질문"(회의 때 답할 것)을 단다. 상태(대기·논의중·결정됨·보류)와 카테고리로 걸러 본다. 다른 사람이 쓴 글은 새로고침 없이 보인다.
- **회의**: 시간을 고르면 멤버별 현지 시각이 바로 보이고(한밤중이면 표시), 다룰 안건을 고른다.
- 기기 시간대와 프로필 시간대가 다르면 상단에 바꾸기 안내가 뜬다.

## 구조

- `supabase/migrations/` — 스키마와 RLS. 모든 데이터는 `workspace_id` 로 공간에 묶이고, 공간 멤버만 읽고 쓸 수 있다. 공간 생성(`create_workspace`)과 초대 수락(`accept_invite`)은 DB 함수로만 가능.
- `app/w/[workspaceId]/` — 공간 안 화면들, `actions.ts` 에 변경 작업(Server Actions).
- `lib/time.ts` — 시간대 변환 (외부 라이브러리 없음).
- Next.js 16: `middleware` 대신 `proxy.ts` 가 세션 갱신과 로그인 보호를 맡는다.
