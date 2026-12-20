import type { Dispatch, SetStateAction } from "react";

/** Interaction state owned by WorkBehindSection and shared with its parts. */
export type WorkBehindUi = {
  activeSlice: string | null;
  setActiveSlice: Dispatch<SetStateAction<string | null>>;
  activeProgressTooltip: number | null;
  setActiveProgressTooltip: Dispatch<SetStateAction<number | null>>;
  isMobile: boolean | undefined;
};
