import { PieceView } from '../../../core/api/models';

/** A piece with the notes that are next to it in the margin. */
export interface Row {
  piece: PieceView;
  notes: PieceView[];
}

/** The notes go in the margin of what they are behind. If there is nothing before them, they are like any other piece. */
export function inRows(pieces: readonly PieceView[]): Row[] {
  const rows: Row[] = [];
  for (const piece of pieces) {
    const last = rows.at(-1);
    if (piece.kind === 'NOTE' && last && last.piece.kind !== 'NOTE') {
      last.notes.push(piece);
    } else {
      rows.push({ piece, notes: [] });
    }
  }
  return rows;
}
