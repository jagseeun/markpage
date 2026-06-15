import { describe, expect, it } from "vitest";

import { mergeRecentDocuments } from "./recent";

describe("mergeRecentDocuments", () => {
  it("keeps local display title and group metadata when merging recent documents", () => {
    const merged = mergeRecentDocuments(
      [
        {
          id: "server-1",
          hash: "abc",
          title: "Original",
          lastPage: 1,
          updatedAt: "2026-01-01T00:00:00.000Z",
          hasLocalSource: false
        }
      ],
      [
        {
          hash: "abc",
          title: "Original",
          displayTitle: "Display name",
          groupName: "Study",
          lastPage: 3,
          updatedAt: "2026-01-02T00:00:00.000Z",
          hasLocalSource: true
        }
      ]
    );

    expect(merged[0]).toMatchObject({
      id: "server-1",
      displayTitle: "Display name",
      groupName: "Study",
      hasLocalSource: true,
      lastPage: 3
    });
  });
});
