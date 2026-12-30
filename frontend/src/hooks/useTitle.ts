import { useEffect } from "react";

export function useTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} · Ahoum Sessions` : "Ahoum Sessions";
  }, [title]);
}
