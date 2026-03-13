export interface Item {
  id: string;
  name: string;
  isBye: boolean;
}

export interface Match {
  id: string;
  round: number;
  position: number;
  item1: Item | null;
  item2: Item | null;
  winner: Item | null;
}

export interface PriorityEntry {
  item: Item;
  rank: number;
  lossRound: number;
}

export interface ConsolationBracket {
  tierId: string;
  tierLabel: string;
  lossRound: number;
  items: Item[];
  rounds: Match[][];
  totalMatches: number;
}
