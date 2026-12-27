import { useEffect, useState } from "react";
import { applyTheme, type Theme } from "../../common/view/applyTheme.ts";
import type { HostEvents, OpenedFile } from "../../common/view/host.ts";
import { Message } from "../../common/view/Message.tsx";
import { useAction } from "../../common/view/useAction.ts";
import { type Model, readModel } from "./model.ts";
import { ModelView } from "./ModelView.tsx";

type Props = { theme: Theme; listen: (events: HostEvents) => void };

export function App({ theme: firstTheme, listen }: Props) {
  const [theme, setTheme] = useState(firstTheme);
  const [model, setModel] = useState<Model>();
  const { error, run } = useAction();

  useEffect(() => applyTheme(theme), [theme]);
  useEffect(() => {
    const open = ({ name, data }: OpenedFile) => run(async () => setModel(await readModel(name, data)));
    listen({
      onContext: ({ theme }) => theme && setTheme(theme),
      onChanged: () => {},
      onOpenFile: (file) => void open(file),
    });
  }, [listen]);

  if (error || !model)
    return (
      <main className="ui notice">
        <Message text={error ?? "Opening the model"} isProblem={Boolean(error)} />
      </main>
    );
  return <ModelView key={model.object.uuid} model={model} />;
}
