import Link from "next/link";
import { ArrowLeft, ArrowUpRight, RotateCcw } from "lucide-react";
import { AuthFrame } from "@/components/auth/auth-frame";
import { Button } from "@/components/ui/button";
import styles from "@/components/auth/auth-frame.module.css";

export default function AuthError() {
  return (
    <AuthFrame>
      <p className={styles.eyebrow}>ENJOY ID · 서가담</p>
      <div className={styles.icon}><RotateCcw size={23} strokeWidth={1.5} aria-hidden="true" /></div>
      <h1 id="auth-heading" className={styles.heading}>로그인을<br />완료하지 못했어요.</h1>
      <p className={styles.description}>로그인 요청이 만료되었거나 연결이 잠시 끊겼을 수 있어요. 통합 로그인에서 다시 시작해 주세요.</p>
      <div className={styles.actions}>
        <Button asChild className={styles.primary}><Link href="/login">통합 로그인 다시 시도<ArrowUpRight aria-hidden="true" /></Link></Button>
        <Button asChild variant="ghost" className={styles.secondary}><Link href="/"><ArrowLeft aria-hidden="true" />서가담 홈으로</Link></Button>
      </div>
      <p className={styles.note}>같은 안내가 반복되면 잠시 후 다시 시도해 주세요.</p>
    </AuthFrame>
  );
}
