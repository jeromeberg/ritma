import { useEffect, useRef, useState } from "react";
import { Message } from "../../common/view/Message.tsx";
import { describeModel } from "./describeModel.ts";
import type { Model } from "./model.ts";
import { type Direction, Viewport } from "./Viewport.ts";

const VIEWS: [Direction, string][] = [
  ["angle", "Angle"],
  ["front", "Front"],
  ["right", "Right"],
  ["top", "Top"],
];
const OTHER_AXIS = { y: "z", z: "y" } as const;

export function ModelView({ model }: { model: Model }) {
  const container = useRef<HTMLDivElement>(null);
  const viewport = useRef<Viewport>(undefined);
  const [up, setUp] = useState(model.up);
  const [isWireframe, setIsWireframe] = useState(false);
  const [canDraw, setCanDraw] = useState(true);

  useEffect(() => {
    try {
      viewport.current = new Viewport(container.current!, model);
    } catch {
      setCanDraw(false);
    }
    return () => viewport.current?.close();
  }, [model]);

  const turn = () => {
    const next = OTHER_AXIS[up];
    setUp(next);
    viewport.current?.setUp(next);
    viewport.current?.fit();
  };
  const toggleWireframe = () => {
    setIsWireframe(!isWireframe);
    viewport.current?.setWireframe(!isWireframe);
  };

  if (!canDraw)
    return (
      <main className="ui notice">
        <Message text="This browser cannot draw 3D graphics here. Check that hardware acceleration is on." />
      </main>
    );
  return (
    <main className="ui model-view">
      <header className="controls" role="toolbar" aria-label="View">
        {VIEWS.map(([direction, label]) => (
          <button key={direction} type="button" onClick={() => viewport.current?.look(direction)}>
            {label}
          </button>
        ))}
        <button type="button" onClick={() => viewport.current?.fit()}>
          Fit
        </button>
        <button type="button" aria-pressed={isWireframe} onClick={toggleWireframe}>
          Wireframe
        </button>
        <button type="button" title="Turn the model if it lies on its side" onClick={turn}>
          {up.toUpperCase()} is up
        </button>
      </header>
      <div ref={container} className="canvas" />
      <footer>{describeModel(model)}</footer>
    </main>
  );
}
