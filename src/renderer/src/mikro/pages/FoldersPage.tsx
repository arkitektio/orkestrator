import { reportErrorAs } from "@/core/notify";
import { PageAction } from "@/core/ui/page-action";
import { MikroFolder } from "@/core/linkers";
import { PlusIcon } from "lucide-react";
import React from "react";
import { useMikro } from "@/mikro/api/funcs";
import {
  GetFoldersDocument,
  GetFoldersQuery,
  GetFoldersQueryVariables,
  useCreateFolderMutation,
} from "../api/graphql";
import { freeName } from "../components/explorer/explorerSelection";
import FolderList from "../components/lists/FolderList";
import { MIKRO_HELP } from "../help";

export type IRepresentationScreenProps = {};

const NEW_FOLDER = "New Folder";

const Page: React.FC<IRepresentationScreenProps> = () => {
  const client = useMikro();
  const [createFolder] = useCreateFolderMutation({ refetchQueries: [GetFoldersDocument] });

  // Top-level names are unique per organization: "New Folder", else the first free
  // "New Folder (n)" among the top-level folders that start that way.
  const createNewFolder = async () => {
    const { data } = await client.query<GetFoldersQuery, GetFoldersQueryVariables>({
      query: GetFoldersDocument,
      variables: {
        filters: { parentless: true, isDefault: false, name: { startsWith: NEW_FOLDER } },
        pagination: { limit: 1000 },
      },
      fetchPolicy: "network-only",
    });
    const name = freeName(NEW_FOLDER, (data?.folders ?? []).map((folder) => folder.name));
    await createFolder({ variables: { input: { name } } });
  };

  return (
    <MikroFolder.ListPage
      title="Folders"
      help={MIKRO_HELP.folders}
      pageActions={
        <>
          <PageAction
            alwaysShow
            size="sm"
            icon={<PlusIcon className="h-4 w-4" />}
            onClick={() => void createNewFolder().catch(reportErrorAs("Couldn't create the folder"))}
          >
            New
          </PageAction>
        </>
      }
    >
      <div className="p-3">
        <FolderList defaultLimit={30} filters={{ parentless: true }} />
      </div>
    </MikroFolder.ListPage>
  );
};

export default Page;
