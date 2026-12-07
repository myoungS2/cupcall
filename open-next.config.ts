// Cloudflare Workers 배포 설정 (OpenNext)
// 모든 화면이 로그인 사용자별로 그때그때 만들어지므로 캐시 저장소(R2)는 쓰지 않는다.
import { defineCloudflareConfig } from '@opennextjs/cloudflare'

export default defineCloudflareConfig({})
