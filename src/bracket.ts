import type { Item, Match, PriorityEntry, ConsolationBracket } from './types';

function nextPowerOf2(n: number): number {
  let p = 1;
  while (p < n) p *= 2;
  return p;
}

export function generateBracket(items: Item[]): Match[][] {
  const size = nextPowerOf2(items.length);
  const padded: Item[] = [...items];

  for (let i = items.length; i < size; i++) {
    padded.push({ id: `bye-${i}`, name: 'BYE', isBye: true });
  }

  const numRounds = Math.log2(size);
  const rounds: Match[][] = [];

  // Round 0: pair all items/byes
  const round0: Match[] = [];
  for (let i = 0; i < size; i += 2) {
    round0.push({
      id: `r0m${i / 2}`,
      round: 0,
      position: i / 2,
      item1: padded[i],
      item2: padded[i + 1],
      winner: null,
    });
  }
  rounds.push(round0);

  // Subsequent rounds (items not yet known, filled as winners propagate)
  for (let r = 1; r < numRounds; r++) {
    const matchCount = Math.pow(2, numRounds - r - 1);
    const round: Match[] = [];
    for (let i = 0; i < matchCount; i++) {
      round.push({
        id: `r${r}m${i}`,
        round: r,
        position: i,
        item1: null,
        item2: null,
        winner: null,
      });
    }
    rounds.push(round);
  }

  return rounds;
}

export function propagateWinner(
  rounds: Match[][],
  roundIndex: number,
  matchPosition: number,
): void {
  const winner = rounds[roundIndex][matchPosition].winner;
  if (!winner || roundIndex + 1 >= rounds.length) return;

  const nextMatchPosition = Math.floor(matchPosition / 2);
  const nextMatch = rounds[roundIndex + 1][nextMatchPosition];

  if (matchPosition % 2 === 0) {
    nextMatch.item1 = winner;
  } else {
    nextMatch.item2 = winner;
  }
}

// Resolve all bye matchups and propagate, iterating until stable.
export function processAllByes(rounds: Match[][]): void {
  let changed = true;
  while (changed) {
    changed = false;
    for (let r = 0; r < rounds.length; r++) {
      for (let m = 0; m < rounds[r].length; m++) {
        const match = rounds[r][m];
        if (match.winner || !match.item1 || !match.item2) continue;

        if (match.item1.isBye || match.item2.isBye) {
          match.winner = match.item1.isBye ? match.item2 : match.item1;
          propagateWinner(rounds, r, m);
          changed = true;
        }
      }
    }
  }
}

export function findNextRealMatch(
  rounds: Match[][],
): { round: number; matchIndex: number } | null {
  for (let r = 0; r < rounds.length; r++) {
    for (let m = 0; m < rounds[r].length; m++) {
      const match = rounds[r][m];
      if (
        !match.winner &&
        match.item1 &&
        !match.item1.isBye &&
        match.item2 &&
        !match.item2.isBye
      ) {
        return { round: r, matchIndex: m };
      }
    }
  }
  return null;
}

export function cloneRounds(rounds: Match[][]): Match[][] {
  const cloneItem = (item: Item | null): Item | null =>
    item ? { ...item } : null;
  return rounds.map((round) =>
    round.map((match) => ({
      ...match,
      item1: cloneItem(match.item1),
      item2: cloneItem(match.item2),
      winner: cloneItem(match.winner),
    }))
  );
}

export function getTierLabel(lossRound: number, totalRounds: number): string {
  if (lossRound === totalRounds) return 'Champion';
  const stepsFromEnd = totalRounds - 1 - lossRound;
  if (stepsFromEnd === 0) return 'Runner-up';
  if (stepsFromEnd === 1) return 'Top 4';
  return `Top ${Math.pow(2, stepsFromEnd + 1)}`;
}

export function getRoundName(roundIndex: number, totalRounds: number): string {
  const stepsFromEnd = totalRounds - 1 - roundIndex;
  if (stepsFromEnd === 0) return 'The Final';
  if (stepsFromEnd === 1) return 'Semi-Final';
  if (stepsFromEnd === 2) return 'Quarter-Final';
  return `Round of ${Math.pow(2, stepsFromEnd + 1)}`;
}

export function generatePriorityList(
  items: Item[],
  rounds: Match[][],
): PriorityEntry[] {
  const totalRounds = rounds.length;
  const lossRoundMap = new Map<string, number>();

  for (const round of rounds) {
    for (const match of round) {
      if (!match.winner || !match.item1 || !match.item2) continue;
      const loser =
        match.winner.id === match.item1.id ? match.item2 : match.item1;
      if (!loser.isBye) {
        lossRoundMap.set(loser.id, match.round);
      }
    }
  }

  const champion = rounds[totalRounds - 1][0]?.winner;
  const realItems = items.filter((i) => !i.isBye);

  // Champion gets lossRound = totalRounds (sentinel: never lost)
  const withLoss = realItems.map((item) => ({
    item,
    lossRound:
      champion && item.id === champion.id
        ? totalRounds
        : (lossRoundMap.get(item.id) ?? -1),
  }));

  // Sort descending: lost later = higher priority
  withLoss.sort((a, b) => b.lossRound - a.lossRound);

  // Assign sequential ranks, grouping same-tier items together
  const result: PriorityEntry[] = [];
  let rank = 1;
  let i = 0;

  while (i < withLoss.length) {
    const tierRound = withLoss[i].lossRound;
    const tierItems: typeof withLoss = [];

    while (i < withLoss.length && withLoss[i].lossRound === tierRound) {
      tierItems.push(withLoss[i]);
      i++;
    }

    for (const entry of tierItems) {
      result.push({ item: entry.item, rank, lossRound: entry.lossRound });
      rank++;
    }
  }

  return result;
}

export function countConsolationMatchups(priorityList: PriorityEntry[]): number {
  const tiers = new Map<number, number>();
  for (const entry of priorityList) {
    tiers.set(entry.lossRound, (tiers.get(entry.lossRound) ?? 0) + 1);
  }
  let total = 0;
  for (const count of tiers.values()) {
    if (count > 1) total += count - 1;
  }
  return total;
}

export function buildConsolationQueue(
  priorityList: PriorityEntry[],
  totalRounds: number,
): ConsolationBracket[] {
  // Group by lossRound
  const tierMap = new Map<number, Item[]>();
  for (const entry of priorityList) {
    const list = tierMap.get(entry.lossRound) ?? [];
    list.push(entry.item);
    tierMap.set(entry.lossRound, list);
  }

  // Sort descending (best losers first)
  const sortedRounds = [...tierMap.keys()].sort((a, b) => b - a);

  const queue: ConsolationBracket[] = [];
  for (const lossRound of sortedRounds) {
    const tierItems = tierMap.get(lossRound)!;
    if (tierItems.length <= 1) continue;

    const shuffled = [...tierItems].sort(() => Math.random() - 0.5);
    const rounds = generateBracket(shuffled);
    processAllByes(rounds);

    queue.push({
      tierId: `tier-${lossRound}`,
      tierLabel: getTierLabel(lossRound, totalRounds),
      lossRound,
      items: shuffled,
      rounds,
      totalMatches: shuffled.length - 1,
    });
  }

  return queue;
}

export function extractConsolationOrder(bracket: ConsolationBracket): Item[] {
  const ranked = generatePriorityList(bracket.items, bracket.rounds);
  return ranked.sort((a, b) => a.rank - b.rank).map((e) => e.item);
}

export function applyConsolationResults(
  priorityList: PriorityEntry[],
  consolationResults: Map<number, Item[]>,
): PriorityEntry[] {
  // Group by lossRound, preserving order
  const tierMap = new Map<number, Item[]>();
  for (const entry of priorityList) {
    const list = tierMap.get(entry.lossRound) ?? [];
    list.push(entry.item);
    tierMap.set(entry.lossRound, list);
  }

  // Reconstruct sorted unique lossRounds in descending order
  const sortedRounds = [...new Set(priorityList.map((e) => e.lossRound))].sort(
    (a, b) => b - a,
  );

  const result: PriorityEntry[] = [];
  let rank = 1;

  for (const lossRound of sortedRounds) {
    const orderedItems = consolationResults.has(lossRound)
      ? consolationResults.get(lossRound)!
      : (tierMap.get(lossRound) ?? []);

    for (const item of orderedItems) {
      result.push({ item, rank, lossRound });
      rank++;
    }
  }

  return result;
}
