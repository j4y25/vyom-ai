"use client";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

let registered = false;

function ensureGsap() {
  if (typeof window === "undefined") return;
  if (!registered) {
    gsap.registerPlugin(ScrollTrigger);
    registered = true;
  }
}

export function prefersReducedMotion(explicitOptOut?: boolean): boolean {
  if (explicitOptOut) return true;
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function animateLandingEntrance(scope: HTMLElement | null, disabled = false): () => void {
  if (!scope || prefersReducedMotion(disabled)) return () => {};
  ensureGsap();
  const ctx = gsap.context(() => {
    gsap.from(".gsap-nav-item", {
      y: -10,
      opacity: 0,
      duration: 0.55,
      stagger: 0.06,
      ease: "power2.out",
      clearProps: "transform",
    });

    gsap.from(".gsap-hero-stagger", {
      y: 22,
      opacity: 0,
      duration: 0.72,
      stagger: 0.09,
      ease: "power3.out",
      delay: 0.08,
      clearProps: "transform",
    });

    gsap.from(".gsap-hero-orb", {
      scale: 0.9,
      opacity: 0,
      duration: 0.9,
      ease: "power3.out",
      delay: 0.14,
      clearProps: "transform",
    });

    gsap.utils.toArray<HTMLElement>(".gsap-reveal-card").forEach((card) => {
      gsap.from(card, {
        y: 24,
        opacity: 0,
        duration: 0.6,
        ease: "power2.out",
        clearProps: "transform",
        scrollTrigger: {
          trigger: card,
          start: "top 88%",
          once: true,
        },
      });
    });
  }, scope);

  return () => ctx.revert();
}

export function animateWorkspaceMount(scope: HTMLElement | null, disabled = false): () => void {
  if (!scope || prefersReducedMotion(disabled)) return () => {};
  ensureGsap();
  const ctx = gsap.context(() => {
    gsap.from(".vyom-logo-mark", {
      scale: 0.86,
      opacity: 0,
      duration: 0.55,
      ease: "power2.out",
      clearProps: "transform",
    });
    gsap.from(".gsap-ws-enter", {
      y: 12,
      opacity: 0,
      duration: 0.5,
      stagger: 0.06,
      ease: "power2.out",
      clearProps: "transform",
    });
  }, scope);
  return () => ctx.revert();
}

export function animateMessageReveal(el: HTMLElement | null, disabled = false): () => void {
  if (!el || prefersReducedMotion(disabled)) return () => {};
  ensureGsap();
  const tween = gsap.from(el, {
    y: 10,
    opacity: 0,
    duration: 0.34,
    ease: "power2.out",
    clearProps: "transform",
  });
  return () => {
    tween.kill();
  };
}

export function attachMagneticEffect(el: HTMLElement | null, disabled = false): () => void {
  if (!el || prefersReducedMotion(disabled)) return () => {};
  ensureGsap();

  const onMove = (ev: MouseEvent) => {
    const rect = el.getBoundingClientRect();
    const dx = ((ev.clientX - (rect.left + rect.width / 2)) / Math.max(1, rect.width)) * 10;
    const dy = ((ev.clientY - (rect.top + rect.height / 2)) / Math.max(1, rect.height)) * 8;
    gsap.to(el, { x: dx, y: dy, duration: 0.28, ease: "power2.out" });
  };

  const onLeave = () => {
    gsap.to(el, { x: 0, y: 0, duration: 0.42, ease: "power3.out" });
  };

  el.addEventListener("mousemove", onMove);
  el.addEventListener("mouseleave", onLeave);
  return () => {
    el.removeEventListener("mousemove", onMove);
    el.removeEventListener("mouseleave", onLeave);
    gsap.set(el, { x: 0, y: 0 });
  };
}
