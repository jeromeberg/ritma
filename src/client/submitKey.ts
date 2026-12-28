import type { KeyboardEvent } from "react";

export const isEnterKey = ({ key, shiftKey, nativeEvent }: KeyboardEvent) =>
  key === "Enter" && !shiftKey && !nativeEvent.isComposing;

export const isSubmitKey = isEnterKey;
