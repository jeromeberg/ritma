import { PLUS } from "../../common/view/drawings.ts";
import { Icon } from "../../common/view/Icon.tsx";
import type { AccountEntry, Folder } from "../shared/protocol.ts";
import type { Api, Place } from "./api.ts";
import { folderName } from "./folderName.ts";
import { FOLDER } from "./drawings.ts";
import { useLoaded } from "../../common/view/useLoaded.ts";

type Shared = {
  api: Api;
  place: Place;
  changes: number;
  onOpen: (place: Place) => void;
  onSettings: (account: string) => void;
};
type Props = Shared & { accounts: AccountEntry[]; onAdd: () => void };

export function FolderList({ accounts, onAdd, ...shared }: Props) {
  return (
    <nav className="folders" aria-label="Mailboxes">
      {accounts.map((account) => (
        <AccountFolders key={account.id} account={account} {...shared} />
      ))}
      <button type="button" className="quiet add" onClick={onAdd}>
        <Icon drawing={PLUS} />
        Add a mailbox
      </button>
    </nav>
  );
}

function AccountFolders({ api, account, place, changes, onOpen, onSettings }: Shared & { account: AccountEntry }) {
  const { data: folders, error } = useLoaded(
    () => api.folders(account.id),
    account.id,
    changes,
    () => api.recallFolders(account.id),
  );
  const problem = error ?? account.problem;
  return (
    <section aria-label={account.address}>
      <header>
        <h2 title={account.address}>{account.address}</h2>
        <button
          type="button"
          className="quiet"
          onClick={() => onSettings(account.id)}
          aria-label={`Settings of ${account.address}`}
        >
          Settings
        </button>
      </header>
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
      {folders?.map((folder) => (
        <FolderButton
          key={folder.path}
          folder={folder}
          isOpen={place.account === account.id && place.folder === folder.path}
          onOpen={() => onOpen({ account: account.id, folder: folder.path })}
        />
      ))}
    </section>
  );
}

function FolderButton({ folder, isOpen, onOpen }: { folder: Folder; isOpen: boolean; onOpen: () => void }) {
  return (
    <button
      type="button"
      className="folder"
      aria-current={isOpen ? "page" : undefined}
      title={folder.path}
      onClick={onOpen}
    >
      <Icon drawing={FOLDER} />
      <span>{folderName(folder)}</span>
      {folder.unread > 0 && <b aria-label={`${folder.unread} unread`}>{folder.unread}</b>}
    </button>
  );
}
