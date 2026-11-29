"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { AlertCircle, ArrowRight, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import styles from "./auth-frame.module.css";

function Fields({ error }: { error: boolean }) {
  const [visible, setVisible] = useState(false);
  const { pending } = useFormStatus();
  return (
    <>
      {error && <p id="link-error" className={styles.alert} role="alert"><AlertCircle size={16} aria-hidden="true" /><span>계정을 연결하지 못했어요. 기존 계정 정보를 확인해 주세요. 계속 실패하면 통합 로그인을 다시 시작해 주세요.</span></p>}
      <fieldset className={styles.fields} disabled={pending}>
        <div className={styles.field}>
          <Label htmlFor="link-email">기존 서가담 이메일</Label>
          <Input id="link-email" name="email" type="email" autoComplete="username" placeholder="이메일 주소를 입력해 주세요" maxLength={254} required className={styles.input} aria-describedby={error ? "link-error" : undefined} />
        </div>
        <div className={styles.field}>
          <Label htmlFor="link-password">기존 비밀번호</Label>
          <div className={styles.password}>
            <Input id="link-password" name="password" type={visible ? "text" : "password"} autoComplete="current-password" placeholder="기존 계정의 비밀번호" required className={styles.input} aria-describedby={error ? "link-error" : undefined} />
            <Button type="button" variant="ghost" size="icon" className={styles.toggle} onClick={() => setVisible(!visible)} aria-label={visible ? "비밀번호 숨기기" : "비밀번호 보기"} aria-pressed={visible}>{visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}</Button>
          </div>
        </div>
      </fieldset>
      <div className={styles.actions}>
        <Button type="submit" disabled={pending} className={styles.primary}>
          {pending ? <><LoaderCircle className="animate-spin" aria-hidden="true" />기록을 연결하는 중…</> : <>기존 기록 연결하기<ArrowRight aria-hidden="true" /></>}
        </Button>
      </div>
      <span className="sr-only" aria-live="polite">{pending ? "기존 계정의 기록을 연결하고 있습니다." : ""}</span>
    </>
  );
}

export function LinkAccountForm({ action, error }: { action: (data: FormData) => Promise<void>; error: boolean }) {
  return <form action={action} className={styles.form}><Fields error={error} /></form>;
}
