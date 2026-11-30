import { beforeEach, describe, expect, test, vi } from "vitest";

import { deleteFolder } from "./actions";

const mocks = vi.hoisted(() => ({
  ask: vi.fn(),
  deleteFolderCommand: vi.fn(),
  sessionIdsInFolder: vi.fn(),
  moveSessionToFolder: vi.fn(),
}));

vi.mock("@tauri-apps/plugin-dialog", () => ({ ask: mocks.ask }));
vi.mock("@notiz/plugin-fs-sync", () => ({
  commands: { deleteFolder: mocks.deleteFolderCommand },
}));
vi.mock("~/store/tinybase/persister/session/ops", () => ({
  sessionOps: {
    sessionIdsInFolder: mocks.sessionIdsInFolder,
    moveSessionToFolder: mocks.moveSessionToFolder,
  },
}));
vi.mock("~/store/tinybase/store/deleteSession", () => ({
  finalizeSessionDeletion: vi.fn(),
}));
vi.mock("~/sidebar/toast/transient", () => ({
  showTransientToast: vi.fn(),
}));

describe("deleteFolder", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.deleteFolderCommand.mockResolvedValue({ status: "ok" });
    mocks.moveSessionToFolder.mockResolvedValue({ status: "ok" });
  });

  test("deletes an empty folder without asking", async () => {
    mocks.sessionIdsInFolder.mockReturnValue([]);

    expect(await deleteFolder("Work")).toBe(true);
    expect(mocks.ask).not.toHaveBeenCalled();
    expect(mocks.deleteFolderCommand).toHaveBeenCalledWith("Work");
  });

  test("keeps everything when the confirmation is cancelled", async () => {
    mocks.sessionIdsInFolder.mockReturnValue(["a"]);
    mocks.ask.mockResolvedValue(false);

    expect(await deleteFolder("Work")).toBe(false);
    expect(mocks.moveSessionToFolder).not.toHaveBeenCalled();
    expect(mocks.deleteFolderCommand).not.toHaveBeenCalled();
  });

  test("moves notes out before deleting the folder", async () => {
    mocks.sessionIdsInFolder.mockReturnValue(["a", "b"]);
    mocks.ask.mockResolvedValue(true);

    expect(await deleteFolder("Work")).toBe(true);
    expect(mocks.moveSessionToFolder.mock.calls).toEqual([
      ["a", ""],
      ["b", ""],
    ]);
    expect(mocks.deleteFolderCommand).toHaveBeenCalledWith("Work");
  });

  test("does not delete the folder when a note cannot be moved", async () => {
    mocks.sessionIdsInFolder.mockReturnValue(["a"]);
    mocks.ask.mockResolvedValue(true);
    mocks.moveSessionToFolder.mockResolvedValue({
      status: "error",
      error: "locked",
    });

    expect(await deleteFolder("Work")).toBe(false);
    expect(mocks.deleteFolderCommand).not.toHaveBeenCalled();
  });
});
