"use client";

import { useEffect, useState } from "react";

type NavigationItem = Readonly<{ id: string; label: string }>;

export function useActiveSection(items: readonly NavigationItem[]) {
  const [activeId, setActiveId] = useState("home");

  useEffect(() => {
    const sections = items.flatMap(({ id }) => {
      const section = document.getElementById(id);
      return section ? [{ id, section }] : [];
    });
    const introduction = document.getElementById("introduction");
    const about = sections.find(({ id }) => id === "about");
    if (introduction && about) sections.push({ id: "about", section: introduction });
    sections.sort((a, b) =>
      a.section.compareDocumentPosition(b.section) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
    );

    const header = document.querySelector(".site-header");
    const updateActiveSection = () => {
      if (window.scrollY <= 1) {
        setActiveId("home");
        return;
      }

      if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) {
        setActiveId(items.at(-1)?.id ?? "home");
        return;
      }

      const line = header?.getBoundingClientRect().height ?? 0;
      const current = [...sections].reverse().find(({ section }) => section.getBoundingClientRect().top <= line + 2);
      setActiveId(current?.id ?? "home");
    };

    updateActiveSection();
    window.addEventListener("scroll", updateActiveSection, { passive: true });
    window.addEventListener("resize", updateActiveSection);
    return () => {
      window.removeEventListener("scroll", updateActiveSection);
      window.removeEventListener("resize", updateActiveSection);
    };
  }, [items]);

  return activeId;
}
