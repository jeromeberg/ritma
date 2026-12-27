import { useEffect, useState } from "react";
import { errorText } from "../../shared/errorText.ts";
import { MIN_SEARCH_LENGTH, type SearchResults } from "../../shared/search.ts";
import { api } from "../api.ts";

const TYPING_PAUSE_MS = 180;
const NOTHING: SearchResults = { threads: [], messages: [] };

type Answer = { text: string; results: SearchResults; error: string };

const NO_ANSWER: Answer = { text: "", results: NOTHING, error: "" };

export function useServerSearch(query: string) {
  const text = query.trim();
  const isLongEnough = text.length >= MIN_SEARCH_LENGTH;
  const [answer, setAnswer] = useState(NO_ANSWER);
  useEffect(() => {
    if (!isLongEnough) return setAnswer(NO_ANSWER);
    const request = new AbortController();
    const show = (results: SearchResults, error = "") => {
      if (!request.signal.aborted) setAnswer({ text, results, error });
    };
    const timer = setTimeout(
      () =>
        api.search(text, request.signal).then(
          (results) => show(results),
          (failure) => show(NOTHING, errorText(failure)),
        ),
      TYPING_PAUSE_MS,
    );
    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [text]);
  if (!isLongEnough) return { ...NOTHING, error: "", isWaiting: false };
  return { ...answer.results, error: answer.error, isWaiting: answer.text !== text };
}
