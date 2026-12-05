/*
 * Adapted from the Magic UI Highlighter (https://magicui.design/docs/components/highlighter).
 *
 * MIT License
 *
 * Copyright (c) Magic UI
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
import { useEffect, useRef, type ReactNode } from "react";
import { annotate } from "rough-notation";

interface HighlighterProps {
  children: ReactNode;
  action?: "highlight" | "underline";
  color: string;
  delay?: number;
  strokeWidth?: number;
}

export function Highlighter({
  children,
  action = "highlight",
  color,
  delay = 0,
  strokeWidth = 2,
}: HighlighterProps) {
  const targetRef = useRef<HTMLElement>(null);
  const Tag = action === "highlight" ? "mark" : "span";

  useEffect(() => {
    const target = targetRef.current;
    if (!target) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let annotation: ReturnType<typeof annotate> | undefined;
    let timer: number | undefined;
    let mounted = true;

    const draw = () => {
      annotation = annotate(target, {
        type: action,
        color,
        strokeWidth,
        padding: 2,
        iterations: 1,
        multiline: action === "highlight",
        animationDuration: 540,
        animate: !motion.matches,
      });

      const svg =
        action === "highlight"
          ? target.previousElementSibling
          : target.nextElementSibling;
      svg?.setAttribute("aria-hidden", "true");
      annotation.show();
    };

    function reveal() {
      void document.fonts.ready.then(() => {
        if (mounted)
          timer = window.setTimeout(draw, motion.matches ? 0 : delay);
      });
    }

    function finishForReducedMotion() {
      if (motion.matches) annotation?.show();
    }

    const observer =
      "IntersectionObserver" in window
        ? new IntersectionObserver((entries, observer) => {
            if (entries.some(({ isIntersecting }) => isIntersecting)) {
              observer.disconnect();
              reveal();
            }
          })
        : null;
    if (observer) observer.observe(target);
    else reveal();

    motion.addEventListener("change", finishForReducedMotion);
    return () => {
      mounted = false;
      observer?.disconnect();
      window.clearTimeout(timer);
      motion.removeEventListener("change", finishForReducedMotion);
      annotation?.remove();
    };
  }, [action, color, delay, strokeWidth]);

  return <Tag ref={targetRef}>{children}</Tag>;
}
