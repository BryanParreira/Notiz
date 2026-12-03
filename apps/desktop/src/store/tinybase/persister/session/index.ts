import * as _UI from "tinybase/ui-react/with-schemas";

import { getCurrentWebviewWindowLabel } from "@notiz/plugin-windows";
import type { Schemas } from "@notiz/store";

import { initSessionOps } from "./ops";
import { createSessionPersister } from "./persister";

import type { Store } from "~/store/tinybase/store/main";

const { useCreatePersister } = _UI as _UI.WithSchemas<Schemas>;

export function useSessionPersister(store: Store) {
  return useCreatePersister(
    store,
    async (store) => {
      const persister = createSessionPersister(store as Store);
      // Other windows get sessions from the main window through the
      // synchronizer. Loading them here would read notes without their text and
      // sync those blanks over the main window's, deleting the note files.
      if (getCurrentWebviewWindowLabel() === "main") {
        await persister.startAutoPersisting();
      }

      initSessionOps({
        store: store as Store,
      });

      return persister;
    },
    [],
  );
}
