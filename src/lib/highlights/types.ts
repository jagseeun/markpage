export type HighlightColor = "yellow" | "green" | "blue" | "red";

export type HighlightRange = {
  startNodePath: string;
  startOffset: number;
  endNodePath: string;
  endOffset: number;
};

export type HighlightRecord = {
  id: string;
  docId: string;
  page: number;
  range: HighlightRange;
  color: HighlightColor;
  createdAt?: string;
  pending?: boolean;
};
