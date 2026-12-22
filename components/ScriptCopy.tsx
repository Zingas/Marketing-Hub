import { CopyButton } from "./CopyButton";

interface Props {
  id?: string;
  title: string;
  length: string;
  script: string;
  notes: string[];
  exampleUrl?: string;
}

/** A script the way a location reads it. Also the live preview in HQ's script editor. */
export function ScriptCopy({ id, title, length, script, notes, exampleUrl }: Props) {
  return (
    <>
      <h2 id={id}>{title}</h2>
      {length ? <p className="script-length">{length}</p> : null}
      {script ? (
        <div className="script-text">
          {script.split(/\n+/).map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </div>
      ) : null}
      <div className="script-actions">
        {script ? <CopyButton text={script} label="Copy script" /> : null}
        {exampleUrl ? (
          <a className="button secondary" href={exampleUrl} target="_blank" rel="noreferrer">
            Watch an example
          </a>
        ) : null}
      </div>
      {notes.length > 0 && (
        <>
          <h3>How to film it</h3>
          <ul className="shot-list">
            {notes.map((note, i) => (
              <li key={i}>{note}</li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
