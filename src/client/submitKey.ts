import type { KeyboardEvent } from "react";

export const isEnterKey = ({ key, shiftKey, nativeEvent }: KeyboardEvent) =>
  key === "Enter" && !shiftKey && !nativeEvent.isComposing;

const isTouchScreen = () => matchMedia("(pointer: coarse)").matches;

export const isSubmitKey = (event: KeyboardEvent) =>
  isEnterKey(event) && (event.metaKey || event.ctrlKey || !isTouchScreen());
