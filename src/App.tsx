import { useState, useEffect, useRef, Fragment } from 'react';
import type { Item, Match, PriorityEntry, ConsolationBracket } from './types';
import {
  generateBracket,
  processAllByes,
  findNextRealMatch,
  propagateWinner,
  cloneRounds,
  getRoundName,
  getTierLabel,
  generatePriorityList,
  countConsolationMatchups,
  buildConsolationQueue,
  extractConsolationOrder,
  applyConsolationResults,
} from './bracket';

type Phase = 'input' | 'voting' | 'results' | 'consolation';

type VoteTime = {
  matchId: string;
  item1: string;
  item2: string;
  ms: number;
};

type VoteSnapshot = {
  rounds: Match[][];
  currentRound: number;
  currentMatchIndex: number;
  completedCount: number;
  phase: Phase;
  consolationQueue: ConsolationBracket[];
  consolationIndex: number;
  consolationRound: number;
  consolationMatch: number;
  consolationCompleted: number;
  consolationResults: Map<number, Item[]>;
  consolationTotal: number;
  voteTimes: VoteTime[];
};

// ── About Screen ─────────────────────────────────────────────────────────────

function AboutScreen({ onBack }: { onBack: () => void }) {
  return (
    <div className="screen input-screen">
      <div className="card">
        <button className="btn-undo" onClick={onBack} style={{ marginBottom: '20px' }}>
          <span aria-hidden="true">← </span>Back
        </button>
        <h2>About Priority Bracket</h2>

        <div className="about-section">
          <h3>Why it was made</h3>
          <p>
            My wishlist of things to buy kept growing past 10 items, and deciding what to save for
            next became genuinely hard. A tournament-style bracket seemed like a fun way to solve
            it, so I built one with Claude.
          </p>
        </div>

        <div className="about-section">
          <h3>How it works</h3>
          <p>
            Your items are seeded into a tournament bracket. Each round you pick a winner from a
            head-to-head matchup. Final priority is determined by how late each item was eliminated;
            the later it lost, the higher it ranks. An optional consolation bracket refines ties
            within the same round.
          </p>
        </div>

        <div className="about-section">
          <h3>Tech stack</h3>
          <p>
            Built with React, TypeScript, and Vite. Runs entirely in the browser. No data stored anywhere.
          </p>
        </div>

        <div className="about-section">
          <h3>Who made it</h3>
          <p>
            <a href="https://www.devinkott.com/" target="_blank" rel="noreferrer" className="about-link">
              Devin Kott
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}

// ── Input Screen ────────────────────────────────────────────────────────────

function InputScreen({
  onStart,
  onAbout,
  showTimer,
  onShowTimerChange,
  keyboardShortcuts,
  onKeyboardShortcutsChange,
}: {
  onStart: (items: Item[]) => void;
  onAbout?: () => void;
  showTimer: boolean;
  onShowTimerChange: (v: boolean) => void;
  keyboardShortcuts: boolean;
  onKeyboardShortcutsChange: (v: boolean) => void;
}) {
  const [text, setText] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  function handleSubmit() {
    if (lines.length < 2) return;
    const items: Item[] = lines.map((name, i) => ({
      id: `item-${i}`,
      name,
      isBye: false,
    }));
    onStart(items);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      handleSubmit();
    }
  }

  const count = lines.length;

  return (
    <div className="screen input-screen">
      <div className="card">
        <h2>Rank Your Items</h2>
        <p className="subtitle">
          Enter the items you want to prioritize — one per line. Then pick
          winners in each head-to-head matchup and we'll build your ranked list!
        </p>

        <label className="field-label" htmlFor="items-input">
          Your items (one per line)
        </label>
        <textarea
          ref={textareaRef}
          id="items-input"
          className="textarea"
          value={text}
          onChange={(e) => setText(e.target.value.replace(/[^a-zA-Z0-9 '\-/().,:!?\n]/g, ''))}
          onKeyDown={handleKeyDown}
          placeholder={
            'Office chair\nMechanical keyboard\nNew headphones\nStanding desk\nWebcam\n4K monitor\n...'
          }
          rows={10}
        />
        <div className="item-count">
          {count === 0 && (
            <>
              No items yet — add at least 2
              <span style={{ color: '#cbd5e1' }}>|</span>
              <button
                className="btn-example"
                onClick={() => {
                  setText('Office chair\nMechanical keyboard\nNew headphones\nStanding desk\nWebcam\n4K monitor');
                  textareaRef.current?.focus();
                }}
              >
                Try an example
              </button>
            </>
          )}
          {count === 1 && '1 item — add at least one more'}
          {count >= 2 && `${count} items ready`}
          {count >= 2 &&
            ` — bracket needs ${count - 1} matchup${count - 1 === 1 ? '' : 's'}`}
        </div>

        <details className="options-section">
          <summary className="options-toggle">
            <span aria-hidden="true" className="options-toggle-icon">▸</span>
            Options
          </summary>
          <div className="options-body">
            <label className="options-row" htmlFor="show-timer-checkbox">
              <input
                id="show-timer-checkbox"
                type="checkbox"
                checked={showTimer}
                onChange={(e) => onShowTimerChange(e.target.checked)}
                aria-describedby="show-timer-desc"
              />
              <div>
                <span className="options-label">Show decision timer</span>
                <span id="show-timer-desc" className="options-description">
                  Times each choice; used to surface your hardest decisions at the end.
                </span>
              </div>
            </label>
            <label className="options-row" htmlFor="keyboard-shortcuts-checkbox">
              <input
                id="keyboard-shortcuts-checkbox"
                type="checkbox"
                checked={keyboardShortcuts}
                onChange={(e) => onKeyboardShortcutsChange(e.target.checked)}
                aria-describedby="keyboard-shortcuts-desc"
              />
              <div>
                <span className="options-label">Keyboard shortcuts</span>
                <span id="keyboard-shortcuts-desc" className="options-description">
                  Use 1 and 2 to vote without clicking.
                </span>
              </div>
            </label>
          </div>
        </details>

        <button
          className="btn btn-primary"
          onClick={handleSubmit}
          disabled={count < 2}
        >
          Generate Bracket →
        </button>

        {onAbout && (
          <button className="btn-about-link" aria-label="About Priority Bracket" onClick={onAbout}>
            About
          </button>
        )}
      </div>
    </div>
  );
}

// ── Bracket Connectors (SVG) ─────────────────────────────────────────────────

function BracketConnectors({ countFrom }: { countFrom: number }) {
  const countTo = Math.ceil(countFrom / 2);
  return (
    <div className="bracket-connectors-wrapper">
      <div className="bracket-connectors-label-spacer" />
      <svg
        viewBox="0 0 40 100"
        preserveAspectRatio="none"
        className="bracket-connectors-svg"
        aria-hidden="true"
        focusable="false"
      >
        {Array.from({ length: countTo }, (_, i) => {
          const topIdx = 2 * i;
          const bottomIdx = Math.min(2 * i + 1, countFrom - 1);
          const y1 = ((2 * topIdx + 1) / (2 * countFrom)) * 100;
          const y2 = ((2 * bottomIdx + 1) / (2 * countFrom)) * 100;
          const yMid = (y1 + y2) / 2;
          const d = `M 0 ${y1} H 20 M 0 ${y2} H 20 M 20 ${y1} V ${y2} M 20 ${yMid} H 40`;
          return <path key={i} d={d} fill="none" stroke="#cbd5e1" strokeWidth="1.5" />;
        })}
      </svg>
    </div>
  );
}

// ── Bracket View ─────────────────────────────────────────────────────────────

function BracketView({ rounds, totalRounds }: { rounds: Match[][]; totalRounds: number }) {
  return (
    <div
      className="bracket-view"
      role="region"
      aria-label={`Tournament bracket: ${rounds.length} round${rounds.length !== 1 ? 's' : ''}`}
    >
      {rounds.map((round, ri) => (
        <Fragment key={ri}>
          <div className="bracket-round">
            <div className="bracket-round-label">{getRoundName(ri, totalRounds)}</div>
            <div className="bracket-round-matches">
              {round.map((match) => {
                const slot1Win =
                  !!match.winner &&
                  match.winner.id === match.item1?.id &&
                  !match.item1?.isBye;
                const slot2Win =
                  !!match.winner &&
                  match.winner.id === match.item2?.id &&
                  !match.item2?.isBye;
                return (
                  <div key={match.id} className="bracket-match">
                    <div
                      className={[
                        'bracket-slot',
                        slot1Win ? 'bracket-winner' : '',
                        match.item1?.isBye ? 'bracket-bye' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    >
                      {match.item1
                        ? match.item1.isBye
                          ? 'BYE'
                          : match.item1.name
                        : '?'}
                      {slot1Win && ' ✓'}
                    </div>
                    <div className="bracket-slot-divider" />
                    <div
                      className={[
                        'bracket-slot',
                        slot2Win ? 'bracket-winner' : '',
                        match.item2?.isBye ? 'bracket-bye' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    >
                      {match.item2
                        ? match.item2.isBye
                          ? 'BYE'
                          : match.item2.name
                        : '?'}
                      {slot2Win && ' ✓'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          {ri < rounds.length - 1 && <BracketConnectors countFrom={round.length} />}
        </Fragment>
      ))}
    </div>
  );
}

// ── Voting Screen ───────────────────────────────────────────────────────────

const isTouchDevice = window.matchMedia('(pointer: coarse)').matches;

function VotingScreen({
  match,
  roundLabel,
  completed,
  total,
  onVote,
  onUndo,
  canUndo,
  showTimer = true,
  keyboardShortcuts = true,
  headingRef,
}: {
  match: Match;
  roundLabel: string;
  completed: number;
  total: number;
  onVote: (winner: Item) => void;
  onUndo: () => void;
  canUndo: boolean;
  showTimer?: boolean;
  keyboardShortcuts?: boolean;
  headingRef?: React.RefObject<HTMLDivElement | null>;
}) {
  const item1 = match.item1!;
  const item2 = match.item2!;
  const progress = total > 0 ? (completed / total) * 100 : 0;

  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    setElapsed(0);
    const id = setInterval(() => setElapsed((e) => e + 500), 500);
    return () => clearInterval(id);
  }, [match.id]);

  useEffect(() => {
    if (!keyboardShortcuts) return;
    function handleKeyDown(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement).tagName;
      if (['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(tag)) return;
      if (e.key === '1') onVote(item1);
      else if (e.key === '2') onVote(item2);
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [item1, item2, onVote, keyboardShortcuts]);

  return (
    <div className="screen voting-screen">
      <div className="voting-header">
        <div className="voting-header-top">
          <h2 className="round-badge" ref={headingRef} tabIndex={-1}>{roundLabel}</h2>
          <button className="btn-undo" onClick={onUndo} disabled={!canUndo}>
            <span aria-hidden="true">← </span>Undo
          </button>
        </div>
        <div className="progress-info" aria-live="polite">
          {completed} of {total} matchups decided
        </div>
        <div
          className="progress-bar"
          role="progressbar"
          aria-valuenow={completed}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-label={`${completed} of ${total} matchups decided`}
        >
          <div className="progress-fill" style={{ width: `${progress}%` }} />
        </div>
      </div>

      <div className="voting-prompt">Which would you rather have?</div>

      <div className="matchup">
        <button className="choice-card" onClick={() => onVote(item1)} aria-label={`Vote for ${item1.name}`}>
          <span className="card-item-name" aria-hidden="true">{item1.name}</span>
          {!isTouchDevice && keyboardShortcuts && <span className="key-hint" aria-hidden="true">[1]</span>}
        </button>
        <div className="vs">VS</div>
        <button className="choice-card" onClick={() => onVote(item2)} aria-label={`Vote for ${item2.name}`}>
          <span className="card-item-name" aria-hidden="true">{item2.name}</span>
          {!isTouchDevice && keyboardShortcuts && <span className="key-hint" aria-hidden="true">[2]</span>}
        </button>
      </div>

      {showTimer && <div className="vote-timer" aria-hidden="true">⏱ {(elapsed / 1000).toFixed(1)}s</div>}
    </div>
  );
}

// ── Results Screen ──────────────────────────────────────────────────────────

function ResultsScreen({
  priorityList,
  totalRounds,
  rounds,
  voteTimes,
  onReset,
  onRefine,
  refineMatchupCount,
  itemCount,
  onUndo,
  canUndo,
  headingRef,
}: {
  priorityList: PriorityEntry[];
  totalRounds: number;
  rounds: Match[][];
  voteTimes: VoteTime[];
  onReset: () => void;
  onRefine?: (priorityList: PriorityEntry[]) => void;
  refineMatchupCount?: number;
  itemCount: number;
  onUndo: () => void;
  canUndo: boolean;
  headingRef?: React.RefObject<HTMLHeadingElement | null>;
}) {
  function getRankClass(rank: number): string {
    if (rank === 1) return 'rank-badge rank-1';
    if (rank === 2) return 'rank-badge rank-2';
    if (rank === 3) return 'rank-badge rank-3';
    return 'rank-badge rank-other';
  }

  // Top 3 hardest choices
  const hardest = [...voteTimes].sort((a, b) => b.ms - a.ms).slice(0, 3);

  // Group into tiers
  const tiers: PriorityEntry[][] = [];
  let current: PriorityEntry[] = [];
  let currentRound = -2;
  for (const entry of priorityList) {
    if (entry.lossRound !== currentRound) {
      if (current.length > 0) tiers.push(current);
      current = [entry];
      currentRound = entry.lossRound;
    } else {
      current.push(entry);
    }
  }
  if (current.length > 0) tiers.push(current);

  return (
    <div className="screen results-screen">
      <div className="results-card">
        <div className="results-header">
          <div className="results-header-row">
            <h2 ref={headingRef} tabIndex={-1}>Your Priority List</h2>
            {canUndo && (
              <button className="btn-undo" onClick={onUndo}>
                <span aria-hidden="true">← </span>Undo
              </button>
            )}
          </div>
          <p className="subtitle">
            Based on your choices — #1 is what you want most.
          </p>
        </div>

        <div className="bracket-scroll-wrap">
          <BracketView rounds={rounds} totalRounds={totalRounds} />
        </div>

        <div className="results-lower">
          <div className="results-sidebar">
            <ol className="priority-list">
              {tiers.map((tier, ti) => (
                <li key={ti} className="priority-group" role="presentation">
                  <div className="tier-label" role="heading" aria-level={3}>
                    {getTierLabel(tier[0].lossRound, totalRounds)}
                  </div>
                  <ol>
                    {tier.map((entry) => (
                      <li
                        key={entry.item.id}
                        className="priority-item"
                      >
                        <div className={getRankClass(entry.rank)}>#{entry.rank}</div>
                        <div className="item-name">{entry.item.name}</div>
                      </li>
                    ))}
                  </ol>
                </li>
              ))}
            </ol>
          </div>

          <div className="results-actions-col">
            {hardest.length >= 3 && (
              <div className="hard-choices">
                <div className="hard-choices-title">Your Hardest Choices</div>
                {hardest.map((vt, i) => (
                  <div key={i} className="hardest-item">
                    <span className="hardest-matchup">
                      {vt.item1} vs {vt.item2}
                    </span>
                    <span className="hardest-time">{(vt.ms / 1000).toFixed(1)} s</span>
                  </div>
                ))}
              </div>
            )}

            {onRefine && refineMatchupCount != null && refineMatchupCount > 0 && (
              <button
                className="btn btn-refine"
                onClick={() => onRefine(priorityList)}
              >
                <span className="refine-title">Refine your ranking</span>
                <span className="refine-detail">
                  {refineMatchupCount} more decision
                  {refineMatchupCount !== 1 ? 's' : ''} to fully rank all {itemCount}{' '}
                  items
                </span>
              </button>
            )}

            <button className="btn btn-secondary" onClick={onReset}>
              Start Over
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── App (state machine) ─────────────────────────────────────────────────────

export default function App() {
  const [showAbout, setShowAbout] = useState(false);
  const [showTimer, setShowTimer] = useState(true);
  const [keyboardShortcuts, setKeyboardShortcuts] = useState(true);
  const [phase, setPhase] = useState<Phase>('input');
  const [items, setItems] = useState<Item[]>([]);
  const [rounds, setRounds] = useState<Match[][]>([]);
  const [currentRound, setCurrentRound] = useState(0);
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);

  // Consolation state
  const [consolationQueue, setConsolationQueue] = useState<ConsolationBracket[]>([]);
  const [consolationIndex, setConsolationIndex] = useState(0);
  const [consolationRound, setConsolationRound] = useState(0);
  const [consolationMatch, setConsolationMatch] = useState(0);
  const [consolationCompleted, setConsolationCompleted] = useState(0);
  const [consolationTotal, setConsolationTotal] = useState(0);
  const [consolationResults, setConsolationResults] = useState<Map<number, Item[]>>(new Map());

  const [phaseAnnouncement, setPhaseAnnouncement] = useState('');
  const votingHeadingRef = useRef<HTMLDivElement>(null);
  const resultsHeadingRef = useRef<HTMLHeadingElement>(null);

  // Undo history
  const [voteHistory, setVoteHistory] = useState<VoteSnapshot[]>([]);

  // Time tracking
  const matchStartTime = useRef<number>(Date.now());
  const [voteTimes, setVoteTimes] = useState<VoteTime[]>([]);

  const totalMatches = items.length > 0 ? items.length - 1 : 0;
  const canUndo = voteHistory.length > 0;

  useEffect(() => {
    const titles: Record<Phase, string> = {
      input: 'Priority Bracket — Add Items',
      voting: 'Priority Bracket — Voting',
      results: 'Priority Bracket — Your Results',
      consolation: 'Priority Bracket — Refining Rankings',
    };
    document.title = titles[phase] ?? 'Priority Bracket';
  }, [phase]);

  function captureSnapshot(): VoteSnapshot {
    return {
      rounds: cloneRounds(rounds),
      currentRound,
      currentMatchIndex,
      completedCount,
      phase,
      consolationQueue: consolationQueue.map((b) => ({ ...b, rounds: cloneRounds(b.rounds) })),
      consolationIndex,
      consolationRound,
      consolationMatch,
      consolationCompleted,
      consolationResults: new Map(consolationResults),
      consolationTotal,
      voteTimes: [...voteTimes],
    };
  }

  function handleStart(newItems: Item[]) {
    const shuffled = [...newItems].sort(() => Math.random() - 0.5);
    const bracket = generateBracket(shuffled);
    processAllByes(bracket);
    const next = findNextRealMatch(bracket);
    if (!next) return;

    setItems(shuffled);
    setRounds(bracket);
    setCurrentRound(next.round);
    setCurrentMatchIndex(next.matchIndex);
    setCompletedCount(0);
    setVoteHistory([]);
    setVoteTimes([]);
    matchStartTime.current = Date.now();
    setPhase('voting');
    setPhaseAnnouncement('Bracket generated. Voting has begun.');
    requestAnimationFrame(() => votingHeadingRef.current?.focus());
  }

  function handleVote(winner: Item) {
    const elapsed = Date.now() - matchStartTime.current;
    const currentMatch = rounds[currentRound][currentMatchIndex];
    const snapshot = captureSnapshot();
    const newVoteTime: VoteTime = {
      matchId: currentMatch.id,
      item1: currentMatch.item1!.name,
      item2: currentMatch.item2!.name,
      ms: elapsed,
    };

    setVoteHistory((prev) => [...prev, snapshot]);
    setVoteTimes((prev) => [...prev, newVoteTime]);

    const cloned = cloneRounds(rounds);
    cloned[currentRound][currentMatchIndex].winner = winner;
    propagateWinner(cloned, currentRound, currentMatchIndex);
    processAllByes(cloned);

    const next = findNextRealMatch(cloned);
    setRounds(cloned);
    setCompletedCount((c) => c + 1);

    if (next) {
      setCurrentRound(next.round);
      setCurrentMatchIndex(next.matchIndex);
      matchStartTime.current = Date.now();
    } else {
      setPhase('results');
      setPhaseAnnouncement('All matchups complete. Your priority list is ready.');
      requestAnimationFrame(() => resultsHeadingRef.current?.focus());
    }
  }

  function handleStartConsolation(priorityList: PriorityEntry[]) {
    const queue = buildConsolationQueue(priorityList, rounds.length);
    if (queue.length === 0) return;

    const total = queue.reduce((sum, b) => sum + b.totalMatches, 0);
    const next = findNextRealMatch(queue[0].rounds)!;

    setConsolationQueue(queue);
    setConsolationIndex(0);
    setConsolationRound(next.round);
    setConsolationMatch(next.matchIndex);
    setConsolationCompleted(0);
    setConsolationTotal(total);
    setConsolationResults(new Map());
    matchStartTime.current = Date.now();
    setPhase('consolation');
    setPhaseAnnouncement('Refining your rankings. Voting has begun.');
    requestAnimationFrame(() => votingHeadingRef.current?.focus());
  }

  function handleConsolationVote(winner: Item) {
    const elapsed = Date.now() - matchStartTime.current;
    const currentBracket = consolationQueue[consolationIndex];
    const currentMatchObj = currentBracket.rounds[consolationRound][consolationMatch];
    const snapshot = captureSnapshot();
    const newVoteTime: VoteTime = {
      matchId: currentMatchObj.id,
      item1: currentMatchObj.item1!.name,
      item2: currentMatchObj.item2!.name,
      ms: elapsed,
    };

    setVoteHistory((prev) => [...prev, snapshot]);
    setVoteTimes((prev) => [...prev, newVoteTime]);

    const clonedRounds = cloneRounds(currentBracket.rounds);
    clonedRounds[consolationRound][consolationMatch].winner = winner;
    propagateWinner(clonedRounds, consolationRound, consolationMatch);
    processAllByes(clonedRounds);

    const updatedBracket: ConsolationBracket = { ...currentBracket, rounds: clonedRounds };
    const next = findNextRealMatch(clonedRounds);
    const newCompleted = consolationCompleted + 1;

    if (next) {
      const newQueue = consolationQueue.map((b, i) =>
        i === consolationIndex ? updatedBracket : b,
      );
      setConsolationQueue(newQueue);
      setConsolationRound(next.round);
      setConsolationMatch(next.matchIndex);
      setConsolationCompleted(newCompleted);
      matchStartTime.current = Date.now();
    } else {
      const order = extractConsolationOrder(updatedBracket);
      const newResults = new Map(consolationResults).set(currentBracket.lossRound, order);
      const nextIndex = consolationIndex + 1;

      if (nextIndex < consolationQueue.length) {
        const nextBracket = consolationQueue[nextIndex];
        const nextMatch = findNextRealMatch(nextBracket.rounds)!;
        setConsolationQueue(
          consolationQueue.map((b, i) => (i === consolationIndex ? updatedBracket : b)),
        );
        setConsolationResults(newResults);
        setConsolationIndex(nextIndex);
        setConsolationRound(nextMatch.round);
        setConsolationMatch(nextMatch.matchIndex);
        setConsolationCompleted(newCompleted);
        matchStartTime.current = Date.now();
      } else {
        setConsolationResults(newResults);
        setPhase('results');
      }
    }
  }

  function handleUndo() {
    if (voteHistory.length === 0) return;
    const snapshot = voteHistory[voteHistory.length - 1];
    setRounds(snapshot.rounds);
    setCurrentRound(snapshot.currentRound);
    setCurrentMatchIndex(snapshot.currentMatchIndex);
    setCompletedCount(snapshot.completedCount);
    setPhase(snapshot.phase);
    setConsolationQueue(snapshot.consolationQueue);
    setConsolationIndex(snapshot.consolationIndex);
    setConsolationRound(snapshot.consolationRound);
    setConsolationMatch(snapshot.consolationMatch);
    setConsolationCompleted(snapshot.consolationCompleted);
    setConsolationResults(snapshot.consolationResults);
    setConsolationTotal(snapshot.consolationTotal);
    setVoteTimes(snapshot.voteTimes);
    setVoteHistory((prev) => prev.slice(0, -1));
    matchStartTime.current = Date.now();
  }

  function handleReset() {
    setPhase('input');
    setItems([]);
    setRounds([]);
    setCurrentRound(0);
    setCurrentMatchIndex(0);
    setCompletedCount(0);
    setConsolationQueue([]);
    setConsolationIndex(0);
    setConsolationRound(0);
    setConsolationMatch(0);
    setConsolationCompleted(0);
    setConsolationTotal(0);
    setConsolationResults(new Map());
    setVoteHistory([]);
    setVoteTimes([]);
  }

  return (
    <div className="app">
      <header className="app-header">
        <span className="header-icon" aria-hidden="true">&#127942;</span>
        <h1>Priority Bracket</h1>
        <div className="header-tagline">
          <div>Created with AI.</div>
          <div><a href="https://www.devinkott.com/" target="_blank" rel="noopener noreferrer" className="copyright-link">&copy; 2026 Devin Kott</a></div>
        </div>
      </header>

      <main className="app-main" aria-label="Main content">
        <div aria-live="polite" aria-atomic="true" className="sr-only">
          {phaseAnnouncement}
        </div>

        {showAbout && <AboutScreen onBack={() => setShowAbout(false)} />}

        {!showAbout && phase === 'input' && (
          <InputScreen
            onStart={handleStart}
            onAbout={() => setShowAbout(true)}
            showTimer={showTimer}
            onShowTimerChange={setShowTimer}
            keyboardShortcuts={keyboardShortcuts}
            onKeyboardShortcutsChange={setKeyboardShortcuts}
          />
        )}

        {phase === 'voting' && rounds.length > 0 && (
          <VotingScreen
            match={rounds[currentRound][currentMatchIndex]}
            roundLabel={getRoundName(currentRound, rounds.length)}
            completed={completedCount}
            total={totalMatches}
            onVote={handleVote}
            onUndo={handleUndo}
            canUndo={canUndo}
            showTimer={showTimer}
            keyboardShortcuts={keyboardShortcuts}
            headingRef={votingHeadingRef}
          />
        )}

        {phase === 'consolation' && consolationQueue.length > 0 && (
          <VotingScreen
            match={
              consolationQueue[consolationIndex].rounds[consolationRound][consolationMatch]
            }
            roundLabel={`Ranking your ${consolationQueue[consolationIndex].tierLabel}`}
            completed={consolationCompleted}
            total={consolationTotal}
            onVote={handleConsolationVote}
            onUndo={handleUndo}
            canUndo={canUndo}
            showTimer={showTimer}
            keyboardShortcuts={keyboardShortcuts}
            headingRef={votingHeadingRef}
          />
        )}

        {phase === 'results' &&
          (() => {
            const base = generatePriorityList(items, rounds);
            const list =
              consolationResults.size > 0
                ? applyConsolationResults(base, consolationResults)
                : base;
            return (
              <ResultsScreen
                priorityList={list}
                totalRounds={rounds.length}
                rounds={rounds}
                voteTimes={voteTimes}
                onReset={handleReset}
                onRefine={consolationResults.size === 0 ? handleStartConsolation : undefined}
                refineMatchupCount={
                  consolationResults.size === 0 ? countConsolationMatchups(base) : 0
                }
                itemCount={items.filter((i) => !i.isBye).length}
                onUndo={handleUndo}
                canUndo={canUndo}
                headingRef={resultsHeadingRef}
              />
            );
          })()}
      </main>
    </div>
  );
}
