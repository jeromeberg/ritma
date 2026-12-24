import { useEffect, useRef } from "react";
import { useStored } from "./shell/useStored.ts";
import { confirmLeaving } from "./unsavedChanges.ts";
import { TEXT_SECTION } from "./useLocation.ts";

export function useTextConfig(section: string, linkTo: (section: string) => string) {
  const [isPreferred, setIsPreferred] = useStored("text-config", false);
  const lastSection = useRef("");
  const isText = section === TEXT_SECTION || (section === "" && isPreferred);
  useEffect(() => {
    if (!isText) lastSection.current = section;
  }, [isText, section]);
  const setIsText = (wantsText: boolean) => {
    if (!confirmLeaving()) return;
    setIsPreferred(wantsText);
    location.replace(linkTo(wantsText ? TEXT_SECTION : lastSection.current));
  };
  return { isText, setIsText };
}
