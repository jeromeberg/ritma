import { AGENT_AVATARS, AGENT_COLORS, type Appearance } from "../shared/agents.ts";
import { Avatar } from "./Avatar.tsx";
import { PictureChoices } from "./ui/PictureChoices.tsx";

type Props = { value: Appearance; onChange: (value: Appearance) => void };

export function AppearancePicker({ value: { avatar, color }, onChange }: Props) {
  return (
    <div className="grid gap-4">
      <PictureChoices
        legend="Character"
        options={AGENT_AVATARS}
        value={avatar}
        onChange={(option) => onChange({ avatar: option, color })}
      >
        {(option) => <Avatar avatar={option} color={color} size="large" />}
      </PictureChoices>
      <PictureChoices
        legend="Color"
        options={AGENT_COLORS}
        value={color}
        onChange={(option) => onChange({ avatar, color: option })}
      >
        {(option) => <Avatar avatar={avatar} color={option} />}
      </PictureChoices>
    </div>
  );
}
