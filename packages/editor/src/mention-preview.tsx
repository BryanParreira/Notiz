import { createContext, type ReactNode, useContext } from "react";

/** What a hover card shows for an @mention. */
export type MentionPreview = {
  title: string;
  subtitle?: string;
  body?: string;
};

export type MentionPreviewResolver = (
  type: string,
  id: string,
) => MentionPreview | null;

const MentionPreviewContext = createContext<MentionPreviewResolver | null>(
  null,
);

export function MentionPreviewProvider({
  resolve,
  children,
}: {
  resolve: MentionPreviewResolver;
  children: ReactNode;
}) {
  return (
    <MentionPreviewContext.Provider value={resolve}>
      {children}
    </MentionPreviewContext.Provider>
  );
}

export function useMentionPreviewResolver(): MentionPreviewResolver | null {
  return useContext(MentionPreviewContext);
}
