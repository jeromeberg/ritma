import { Fragment } from "react";

type Props = { text: string; openLink: (url: string) => void };

const LINK = /(https?:\/\/[^\s<>"\]]*[^\s<>"\].,;:!?)'])/;

export function MailText({ text, openLink }: Props) {
  return (
    <div className="mail-text">
      {text.split("\n").map((line, index) => (
        <Fragment key={index}>
          {line.startsWith(">") ? (
            <span className="quoted">{line}</span>
          ) : (
            <LineWithLinks line={line} openLink={openLink} />
          )}
          {"\n"}
        </Fragment>
      ))}
    </div>
  );
}

function LineWithLinks({ line, openLink }: { line: string; openLink: (url: string) => void }) {
  return line.split(LINK).map((part, index) =>
    index % 2 === 1 ? (
      <a
        key={index}
        href={part}
        onClick={(event) => {
          event.preventDefault();
          openLink(part);
        }}
      >
        {part}
      </a>
    ) : (
      part
    ),
  );
}
