import { Check, ShieldCheck } from "lucide-react";
import { AuthFrame } from "./auth-frame";
import { LinkAccountForm } from "./link-account-form";
import { Button } from "@/components/ui/button";
import styles from "./auth-frame.module.css";

export function LinkAccountContent({email,error,action}:{email?: string | null;error:boolean;action:(data:FormData)=>Promise<void>}) {
  return (
    <AuthFrame>
      <ol className={styles.steps} aria-label="계정 연결 진행 단계">
        <li><Check size={13} aria-hidden="true" />통합 로그인 완료</li>
        <li aria-current="step">기존 기록 연결</li>
      </ol>
      <h1 id="auth-heading" className={styles.heading}>기록은 그대로,<br />계정은 하나로.</h1>
      <p className={styles.description}>처음 한 번만 기존 계정을 확인해 주세요.<br />읽어온 책과 독서 기록을 Enjoy ID로 이어갈 수 있어요.</p>
      <div className={styles.account}>
        <ShieldCheck size={17} aria-hidden="true" />
        <div><strong>인증된 Enjoy ID</strong><p>{email || "통합 인증을 완료한 계정"}</p></div>
      </div>
      <LinkAccountForm action={action} error={error} />
      <div className={styles.help}><strong>구글·카카오로만 이용하셨나요?</strong>기존 비밀번호가 없는 계정은 관리자에게 기록 연결을 요청해 주세요.</div>
      <form method="post" action="/auth/signout" className={styles.logout}>
        <Button type="submit" variant="link">다른 Enjoy ID로 이용하기</Button>
      </form>
    </AuthFrame>
  );
}
