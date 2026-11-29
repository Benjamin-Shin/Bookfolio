import Image from "next/image";
import { BookOpen, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import styles from "./auth-frame.module.css";

export function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <main className={styles.page}>
      <div className={styles.frame}>
        <aside className={styles.story} aria-label="서가담 소개">
          <Image src="/assets/landing-hero-bg.png" alt="" fill sizes="(max-width: 760px) 100vw, 380px" className={styles.photo} />
          <div className={styles.storyContent}>
            <p className={styles.wordmark}><BookOpen size={20} aria-hidden="true" /> 서가담</p>
            <div className={styles.quote}>
              <span className={styles.rule} aria-hidden="true" />
              <h2>읽고, 담고,<br />이어가는 이야기.</h2>
              <p>당신이 읽어온 시간과<br />아직 읽지 않은 이야기가 만나는 곳.</p>
            </div>
            <p className={styles.identity}><ShieldCheck size={16} aria-hidden="true" /> Enjoy ID와 함께하는 서가담</p>
          </div>
        </aside>
        <section className={styles.content} aria-labelledby="auth-heading">{children}</section>
      </div>
    </main>
  );
}
