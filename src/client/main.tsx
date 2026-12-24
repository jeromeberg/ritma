import { StrictMode, useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { APP_NAME } from "../shared/app.ts";
import { api } from "./api.ts";
import { Login } from "./Login.tsx";
import "./styles.css";
import { Workspace } from "./Workspace.tsx";

function Root() {
  const [signedIn, setSignedIn] = useState<boolean>();
  const onSignedOut = useCallback(() => setSignedIn(false), []);
  useEffect(() => {
    document.title = APP_NAME;
    api
      .session()
      .then((session) => setSignedIn(session.signedIn))
      .catch(onSignedOut);
  }, [onSignedOut]);
  if (signedIn === undefined) return null;
  return signedIn ? <Workspace onSignedOut={onSignedOut} /> : <Login onSignedIn={() => setSignedIn(true)} />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
