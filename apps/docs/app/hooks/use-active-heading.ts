import { useEffect, useState } from "react";

export function useActiveHeading(ids: string[]): string {
  const [activeId, setActiveId] = useState("");

  useEffect(() => {
    const headings = ids.flatMap((id) => document.getElementById(id) ?? []);
    headings.reverse();
    const last = headings[0];
    if (!last) return;
    const offset = Number.parseFloat(getComputedStyle(last).scrollMarginTop);

    const update = () => {
      const bottom = document.documentElement.scrollHeight - window.innerHeight;
      // Several section links can lead to the same final scroll position.
      // Prefer the focused destination when it fits below the sticky header.
      if (bottom > 0 && window.scrollY >= bottom - 1) {
        const target = headings.find(
          (heading) => heading === document.activeElement
        );
        setActiveId(
          target && target.getBoundingClientRect().top >= offset - 1
            ? target.id
            : last.id
        );
        return;
      }
      const current = headings.find(
        (heading) => heading.getBoundingClientRect().top <= offset + 1
      );
      setActiveId(current?.id ?? "");
    };
    const onFocus = (event: FocusEvent) => {
      if (event.target instanceof HTMLElement && ids.includes(event.target.id))
        update();
    };
    update();
    document.addEventListener("focusin", onFocus);
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      document.removeEventListener("focusin", onFocus);
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [ids]);

  return activeId;
}
