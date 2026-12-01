"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type MouseEvent } from "react";
import styles from "./login-screen.module.css";

const CONTINUE_COURSES = [
  { title: "Introduction to Data Analysis", lesson: 7, total: 10, progress: 68 },
  { title: "Design Fundamentals", lesson: 4, total: 12, progress: 32 },
  { title: "Cybersecurity Basics", lesson: 9, total: 14, progress: 81 },
  { title: "Communication Skills", lesson: 2, total: 8, progress: 18 },
  { title: "Project Management", lesson: 5, total: 9, progress: 54 },
];

const DEFAULT_LINES = [
  "Every expert was once a beginner.",
  "Small steps, taken daily, move mountains.",
  "Curiosity is the first lesson.",
  "Your next chapter starts with one page.",
  "What you learn today, you will teach tomorrow.",
];

const PETALS = [
  { left: "8%", delay: "0s", duration: "13s", size: 8 },
  { left: "18%", delay: "2.2s", duration: "15s", size: 11 },
  { left: "31%", delay: "4.4s", duration: "12s", size: 7 },
  { left: "44%", delay: "1.1s", duration: "16s", size: 10 },
  { left: "57%", delay: "3.3s", duration: "14s", size: 8 },
  { left: "69%", delay: "5.5s", duration: "13.5s", size: 12 },
  { left: "80%", delay: "0.8s", duration: "15.5s", size: 7 },
  { left: "90%", delay: "3.8s", duration: "12.5s", size: 9 },
];

type LoginValues = { email: string; password: string };

type LoginScreenProps = {
  onSubmit: (values: LoginValues) => Promise<void>;
  heroImage?: string;
  lines?: string[];
};

function emailMessage(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "Enter your email address.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return "Enter a valid email, like name@school.edu.";
  }
  return "";
}

function passwordMessage(value: string) {
  return value ? "" : "Enter your password.";
}

function shift(amount: number, x: number, y: number) {
  return `translate(${x * amount}px, ${y * amount}px)`;
}

export function LoginScreen({ onSubmit, heroImage, lines = DEFAULT_LINES }: LoginScreenProps) {
  const emailId = useId();
  const passwordId = useId();
  const emailErrorId = useId();
  const passwordErrorId = useId();
  const capsId = useId();
  const alertId = useId();
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const emailWrapRef = useRef<HTMLDivElement>(null);
  const passwordWrapRef = useRef<HTMLDivElement>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [emailTouched, setEmailTouched] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [alert, setAlert] = useState("");
  const [phase, setPhase] = useState<"idle" | "loading" | "success">("idle");
  const [lineIndex, setLineIndex] = useState(0);
  const [courseIndex, setCourseIndex] = useState(0);
  const [parallax, setParallax] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motion.matches || lines.length < 2) return;
    const timer = window.setInterval(() => {
      setLineIndex((current) => (current + 1) % lines.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [lines]);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motion.matches) return;
    const timer = window.setInterval(() => {
      setCourseIndex((current) => (current + 1) % CONTINUE_COURSES.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, []);

  function shake(target: "email" | "password") {
    const node = target === "email" ? emailWrapRef.current : passwordWrapRef.current;
    if (!node) return;
    node.classList.remove(styles.shake);
    void node.offsetWidth;
    node.classList.add(styles.shake);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextEmailError = emailMessage(email);
    const nextPasswordError = passwordMessage(password);
    setEmailTouched(true);
    setPasswordTouched(true);
    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);
    setAlert("");
    if (nextEmailError || nextPasswordError) {
      const first = nextEmailError ? "email" : "password";
      shake(first);
      (first === "email" ? emailRef : passwordRef).current?.focus();
      return;
    }
    setPhase("loading");
    try {
      await onSubmit({ email: email.trim(), password });
      setPhase("success");
    } catch (error) {
      setPhase("idle");
      setAlert(error instanceof Error ? error.message : "Unable to sign in.");
    }
  }

  function onSceneMove(event: MouseEvent<HTMLElement>) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rect = event.currentTarget.getBoundingClientRect();
    setParallax({
      x: (event.clientX - rect.left) / rect.width - 0.5,
      y: (event.clientY - rect.top) / rect.height - 0.5,
    });
  }

  const shownEmailError = emailTouched ? emailError : "";
  const shownPasswordError = passwordTouched ? passwordError : "";
  const quote = lines[lineIndex] ?? lines[0];
  const course = CONTINUE_COURSES[courseIndex] ?? CONTINUE_COURSES[0];

  return (
    <div className={styles.screen}>
      <section className={styles.formSide}>
        <div className={styles.glowLavender} />
        <div className={styles.glowPeach} />
        <div className={styles.grid} />
        <span className={styles.sparkle} />
        <span className={styles.sparkle} />
        <span className={styles.sparkle} />
        <span className={styles.sparkle} />
        <div className={styles.card}>
          <div className={`${styles.brand} ${styles.rise}`}>
            <span className={styles.badge} aria-hidden="true">
              <BookIcon />
            </span>
            <span className={styles.brandText}>
              <span className={styles.brandName}>LMS</span>
              <span className={styles.brandTag}>Learning</span>
            </span>
          </div>
          <h1 className={styles.rise}>Welcome back</h1>
          <p className={`${styles.sub} ${styles.rise}`}>Sign in to pick up your courses where you left them.</p>
          {alert ? (
            <p id={alertId} className={styles.alert} role="alert">
              <AlertIcon />
              <span>{alert}</span>
            </p>
          ) : null}
          <form className={styles.form} onSubmit={handleSubmit} noValidate>
            <div className={`${styles.field} ${styles.rise}`}>
              <label htmlFor={emailId}>Email address</label>
              <div
                className={`${styles.control} ${emailTouched && !emailError && email ? styles.valid : ""}`}
                ref={emailWrapRef}
              >
                <MailIcon />
                <input
                  ref={emailRef}
                  id={emailId}
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="name@school.edu"
                  value={email}
                  aria-invalid={shownEmailError ? true : undefined}
                  aria-describedby={shownEmailError ? emailErrorId : undefined}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    if (emailTouched) setEmailError(emailMessage(event.target.value));
                  }}
                  onBlur={() => {
                    setEmailTouched(true);
                    setEmailError(emailMessage(email));
                  }}
                />
              </div>
              {shownEmailError ? (
                <p id={emailErrorId} className={styles.hint} role="alert">
                  {shownEmailError}
                </p>
              ) : null}
            </div>
            <div className={`${styles.field} ${styles.rise}`}>
              <label htmlFor={passwordId}>Password</label>
              <div className={styles.control} ref={passwordWrapRef}>
                <LockIcon />
                <input
                  ref={passwordRef}
                  id={passwordId}
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  aria-invalid={shownPasswordError ? true : undefined}
                  aria-describedby={
                    [shownPasswordError ? passwordErrorId : "", capsLock ? capsId : ""].filter(Boolean).join(" ") ||
                    undefined
                  }
                  onChange={(event) => {
                    setPassword(event.target.value);
                    if (passwordTouched) setPasswordError(passwordMessage(event.target.value));
                  }}
                  onBlur={() => {
                    setPasswordTouched(true);
                    setPasswordError(passwordMessage(password));
                    setCapsLock(false);
                  }}
                  onKeyUp={(event) => setCapsLock(event.getModifierState("CapsLock"))}
                />
                <button
                  type="button"
                  className={styles.eye}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((current) => !current)}
                >
                  {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                </button>
              </div>
              {shownPasswordError ? (
                <p id={passwordErrorId} className={styles.hint} role="alert">
                  {shownPasswordError}
                </p>
              ) : null}
              {capsLock ? (
                <p id={capsId} className={styles.caps} role="alert">
                  Caps Lock is on.
                </p>
              ) : null}
            </div>
            <button
              type="submit"
              className={`${styles.submit} ${styles.rise} ${phase === "success" ? styles.success : ""}`}
              disabled={phase !== "idle"}
            >
              {phase === "loading" ? (
                <>
                  <span className={styles.spinner} aria-hidden="true" />
                  Signing in…
                </>
              ) : phase === "success" ? (
                <>
                  <CheckIcon />
                  Signed in
                </>
              ) : (
                "Sign in"
              )}
            </button>
            <p className={`${styles.secure} ${styles.rise}`}>
              <LockIcon />
              <span>Your connection is encrypted. New here? Ask your administrator for an invite.</span>
            </p>
          </form>
        </div>
      </section>
      <aside className={styles.scene} onMouseMove={onSceneMove} onMouseLeave={() => setParallax({ x: 0, y: 0 })}>
        <div className={styles.sceneInner}>
          {heroImage ? (
            <img
              src={heroImage}
              alt=""
              className={styles.photo}
              style={{ transform: shift(10, parallax.x, parallax.y) }}
            />
          ) : (
            <Scenery parallax={parallax} />
          )}
          {PETALS.map((petal) => (
            <span
              key={petal.left}
              className={styles.petal}
              style={{
                left: petal.left,
                animationDelay: petal.delay,
                animationDuration: petal.duration,
                width: petal.size,
                height: petal.size + 3,
              }}
            />
          ))}
        </div>
        <div className={styles.learnCard}>
          <div className={styles.learnTop} key={course.title}>
            <span className={styles.lessonMark}>{course.lesson}</span>
            <div>
              <p className={styles.kicker}>Continue learning</p>
              <p className={styles.course}>{course.title}</p>
            </div>
          </div>
          <div className={styles.bar} aria-hidden="true">
            <span style={{ width: `${course.progress}%` }} />
          </div>
          <p className={styles.meta}>
            Lesson {course.lesson} of {course.total} · {course.progress}% complete
          </p>
        </div>
        <div className={styles.quotes}>
          <p className={styles.quote} key={quote}>
            {quote}
          </p>
          <div className={styles.dashes}>
            {lines.map((line, index) => (
              <button
                key={line}
                type="button"
                aria-label={line}
                aria-current={index === lineIndex ? "true" : undefined}
                onClick={() => setLineIndex(index)}
              />
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}

function Scenery({ parallax }: { parallax: { x: number; y: number } }) {
  return (
    <>
      <div className={styles.layer} style={{ transform: shift(8, parallax.x, parallax.y) }}>
        <svg className={styles.sky} viewBox="0 0 800 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <defs>
            <linearGradient id="ll-sky" x1="0" y1="0" x2="0.2" y2="1">
              <stop offset="0%" stopColor="#4d2f9e" />
              <stop offset="38%" stopColor="#b06ad4" />
              <stop offset="72%" stopColor="#f0a7c0" />
              <stop offset="100%" stopColor="#ffd0b0" />
            </linearGradient>
            <radialGradient id="ll-sun" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fff7e8" />
              <stop offset="40%" stopColor="#ffc9a0" />
              <stop offset="100%" stopColor="#ffc9a0" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="800" height="1000" fill="url(#ll-sky)" />
          <circle cx="590" cy="230" r="170" fill="url(#ll-sun)" />
          <circle cx="590" cy="230" r="36" fill="#fff3d8" />
          <ellipse cx="180" cy="180" rx="70" ry="22" fill="#fff" opacity="0.18" />
          <ellipse cx="240" cy="190" rx="50" ry="16" fill="#fff" opacity="0.14" />
          <ellipse cx="430" cy="140" rx="64" ry="18" fill="#fff" opacity="0.12" />
          <circle className={styles.star} cx="90" cy="70" r="2" fill="#fff" />
          <circle className={styles.star} cx="180" cy="120" r="1.5" fill="#fff" style={{ animationDelay: "0.5s" }} />
          <circle className={styles.star} cx="280" cy="60" r="1.4" fill="#fff" style={{ animationDelay: "1.1s" }} />
          <circle className={styles.star} cx="390" cy="100" r="1.8" fill="#fff" style={{ animationDelay: "0.3s" }} />
          <circle className={styles.star} cx="700" cy="70" r="1.5" fill="#fff" style={{ animationDelay: "1.5s" }} />
          <circle className={styles.star} cx="740" cy="150" r="1.3" fill="#fff" style={{ animationDelay: "0.9s" }} />
        </svg>
      </div>
      <div className={styles.layer} style={{ transform: shift(16, parallax.x, parallax.y) }}>
        <svg className={styles.mountains} viewBox="0 0 800 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <path d="M-20 640 L120 470 L230 560 L360 390 L470 500 L600 360 L720 500 L840 430 L840 1000 L-20 1000 Z" fill="#a98be0" />
          <path d="M360 390 L410 430 L360 450 L320 420 Z" fill="#f4e4f8" opacity="0.7" />
          <path d="M600 360 L650 410 L590 430 L560 400 Z" fill="#f7e7f4" opacity="0.65" />
          <path d="M-20 720 L150 560 L280 680 L430 520 L590 690 L760 540 L840 640 L840 1000 L-20 1000 Z" fill="#6d49b8" />
          <path className={styles.mist} d="M-20 760 C140 720 250 800 420 750 C590 700 680 810 840 740 L840 830 L-20 830 Z" fill="#f6e7f4" opacity="0.4" />
        </svg>
      </div>
      <div className={styles.layer} style={{ transform: shift(26, parallax.x, parallax.y) }}>
        <svg className={styles.lake} viewBox="0 0 800 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <path d="M-20 800 C180 740 340 860 520 790 C680 730 760 820 840 770 L840 1000 L-20 1000 Z" fill="#4d348c" />
          <path d="M-20 860 C200 820 360 900 560 850 C700 810 780 870 840 840 L840 1000 L-20 1000 Z" fill="#3d2874" />
          <path d="M120 870 C220 856 280 886 390 868" stroke="#ffe7cf" strokeWidth="3" fill="none" opacity="0.75" />
          <path d="M430 920 C530 900 600 936 710 910" stroke="#f7c6d8" strokeWidth="2.5" fill="none" opacity="0.8" />
          <path d="M70 950 C180 934 240 968 360 948" stroke="#fff" strokeWidth="2" fill="none" opacity="0.4" />
          <ellipse cx="590" cy="900" rx="28" ry="8" fill="#ffe7c4" opacity="0.35" />
        </svg>
      </div>
      <div className={styles.layer} style={{ transform: shift(36, parallax.x, parallax.y) }}>
        <svg className={styles.tree} viewBox="0 0 800 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <path d="M-20 930 C160 900 280 960 460 920 C640 880 740 940 840 910 L840 1000 L-20 1000 Z" fill="#3a2268" opacity="0.55" />
          <g className={styles.treeSway}>
            <path d="M630 940 C618 790 660 700 638 560" stroke="#3a2466" strokeWidth="9" fill="none" strokeLinecap="round" />
            <path d="M636 730 C540 710 490 660 470 600" stroke="#3a2466" strokeWidth="4" fill="none" strokeLinecap="round" />
            <path d="M634 650 C720 620 770 560 786 500" stroke="#3a2466" strokeWidth="4" fill="none" strokeLinecap="round" />
            <path d="M632 600 C580 560 560 510 570 470" stroke="#3a2466" strokeWidth="3" fill="none" strokeLinecap="round" />
            <circle cx="450" cy="575" r="20" fill="#f4a4be" />
            <circle cx="486" cy="548" r="15" fill="#f8c8d8" />
            <circle cx="520" cy="590" r="11" fill="#e7c4f6" />
            <circle cx="788" cy="486" r="18" fill="#f4a4be" />
            <circle cx="754" cy="500" r="13" fill="#e7c4f6" />
            <circle cx="812" cy="510" r="10" fill="#f8c8d8" />
            <circle cx="568" cy="458" r="14" fill="#f4a4be" />
            <circle cx="548" cy="482" r="9" fill="#f8c8d8" />
            <circle cx="610" cy="530" r="12" fill="#f7c4d6" />
            <circle cx="660" cy="510" r="15" fill="#f4a4be" />
          </g>
        </svg>
      </div>
    </>
  );
}

function AlertIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v5" />
      <path d="M12 16.5h.01" />
    </svg>
  );
}

function BookIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <path d="M12 6.2C10.2 4.8 7.6 4.4 4.5 5.1V18c3-.7 5.6-.3 7.5 1.1 1.9-1.4 4.5-1.8 7.5-1.1V5.1c-3.1-.7-5.7-.3-7.5 1.1Z" />
      <path d="M12 6.2V19.1" />
    </svg>
  );
}

function MailIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <rect x="3.5" y="5.5" width="17" height="13" rx="2" />
      <path d="m4.5 7 7.5 6L19.5 7" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

function EyeIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <path d="M2.5 12S6.5 6.5 12 6.5 21.5 12 21.5 12 17.5 17.5 12 17.5 2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="2.5" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <path d="M4 5.5 19 19" />
      <path d="M9.2 9.4A3 3 0 0 0 12 15a3 3 0 0 0 2.6-1.5" />
      <path d="M6.2 7.6C4.2 9 2.8 12 2.8 12S6.6 17.5 12 17.5c1.3 0 2.5-.3 3.6-.8" />
      <path d="M10 6.7A8 8 0 0 1 12 6.5c5.4 0 9.2 5.5 9.2 5.5a15 15 0 0 1-2.2 2.7" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
      <path d="m5 12 5 5L20 7" />
    </svg>
  );
}
