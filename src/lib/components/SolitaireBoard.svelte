<script lang="ts">
  import CardView from './CardView.svelte';
  import {
    canAutoFinishSolitaire,
    getLegalDestinations,
    getSolitaireDefinition
  } from '../cards/engine';
  import type { Card, Pile, SolitaireHint, SolitaireMove, SolitaireState } from '../cards/types';
  import type { GameRulesMap, SolitaireGameId } from '../core/types';
  import { haptics } from '../core/haptics';
  import { sound } from '../core/sound';

  interface Props {
    gameId: SolitaireGameId;
    board: SolitaireState;
    rules: GameRulesMap[SolitaireGameId];
    fourColor: boolean;
    activeHint: SolitaireHint | null;
    onMove: (move: SolitaireMove) => void;
    onAutoFinish: () => void;
    onCycleTap?: (move: SolitaireMove) => void;
  }

  let {
    gameId,
    board,
    rules,
    fourColor,
    activeHint,
    onMove,
    onAutoFinish,
    onCycleTap
  }: Props = $props();

  let boardEl: HTMLDivElement | undefined = $state();
  let boardHeight = $state(600);
  let boardWidth = $state(400);

  // Continuous GPU FLIP card position cache (runs synchronously before browser paint!)
  let prevRects = new Map<string, { left: number; top: number }>();
  let stockOriginRect: { left: number; top: number } | null = null;
  let lastActionWasStock = false;

  function captureCardPositions() {
    if (!boardEl) return;
    const next = new Map<string, { left: number; top: number }>();
    const els = boardEl.querySelectorAll<HTMLElement>('[data-card-id]');
    for (const el of els) {
      const id = el.dataset.cardId!;
      const r = el.getBoundingClientRect();
      next.set(id, { left: r.left, top: r.top });
    }
    const stockEl = boardEl.querySelector<HTMLElement>('.stock-slot');
    if (stockEl) {
      const sr = stockEl.getBoundingClientRect();
      stockOriginRect = { left: sr.left, top: sr.top };
    }
    prevRects = next;
  }

  // Synchronous post-DOM FLIP flight (no rAF delay -> zero 1-frame teleport flash!)
  $effect(() => {
    void board;
    if (!boardEl) return;

    const oldRects = prevRects;
    const fromStock = lastActionWasStock ? stockOriginRect : null;
    lastActionWasStock = false;

    const els = boardEl.querySelectorAll<HTMLElement>('[data-card-id]');
    const nextRects = new Map<string, { left: number; top: number }>();
    let stockStagger = 0;

    for (const el of els) {
      const id = el.dataset.cardId!;
      const r = el.getBoundingClientRect();
      nextRects.set(id, { left: r.left, top: r.top });

      let origin = oldRects.get(id);
      let isFreshDeal = false;
      if (!origin && fromStock && oldRects.size > 0) {
        origin = fromStock;
        isFreshDeal = true;
      }

      if (origin) {
        const dx = origin.left - r.left;
        const dy = origin.top - r.top;
        const dist = Math.hypot(dx, dy);
        if (dist > 3) {
          const parent = el.closest<HTMLElement>('.tableau-card, .card-wrap');
          if (parent) parent.classList.add('flying');

          const duration = isFreshDeal
            ? Math.min(270, 175 + dist * 0.16)
            : Math.min(250, 160 + dist * 0.14);
          const delay = isFreshDeal ? Math.min(180, stockStagger * 22) : 0;
          if (isFreshDeal) stockStagger++;

          // Subtle lift & arc mid-flight so cards visibly float over stacks
          const anim = el.animate(
            [
              {
                transform: `translate3d(${dx}px, ${dy}px, 0) scale(${isFreshDeal ? 0.9 : 1.03})`,
                filter: 'drop-shadow(0 12px 18px rgba(0, 0, 0, 0.55))'
              },
              {
                transform: `translate3d(${dx * 0.35}px, ${dy * 0.35 - 10}px, 0) scale(1.06)`,
                filter: 'drop-shadow(0 18px 26px rgba(0, 0, 0, 0.6))',
                offset: 0.45
              },
              {
                transform: 'translate3d(0, 0, 0) scale(1)',
                filter: 'drop-shadow(0 2px 4px rgba(0, 0, 0, 0.2))'
              }
            ],
            {
              duration,
              delay,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              fill: delay > 0 ? 'backwards' : 'none'
            }
          );
          const cleanup = () => {
            if (parent) parent.classList.remove('flying');
          };
          anim.onfinish = cleanup;
          anim.oncancel = cleanup;
        }
      }
    }

    const stockEl = boardEl.querySelector<HTMLElement>('.stock-slot');
    if (stockEl) {
      const sr = stockEl.getBoundingClientRect();
      stockOriginRect = { left: sr.left, top: sr.top };
    }
    prevRects = nextRects;
  });

  function shakeCard(cardId: string) {
    if (!boardEl) return;
    const el = boardEl.querySelector<HTMLElement>(`[data-card-id="${cardId}"]`);
    if (!el) return;
    el.animate(
      [
        { transform: 'translate3d(0, 0, 0)' },
        { transform: 'translate3d(-6px, 0, 0)' },
        { transform: 'translate3d(6px, 0, 0)' },
        { transform: 'translate3d(-4px, 0, 0)' },
        { transform: 'translate3d(0, 0, 0)' }
      ],
      { duration: 210, easing: 'ease-out' }
    );
  }

  $effect(() => {
    if (!boardEl) return;
    const ro = new ResizeObserver((entries) => {
      for (const e of entries) {
        boardHeight = e.contentRect.height;
        boardWidth = e.contentRect.width;
      }
    });
    ro.observe(boardEl);
    return () => ro.disconnect();
  });

  let colCount = $derived(board.pileOrder.tableau.length);
  let topSlotCount = $derived(
    (board.pileOrder.stock ? 1 : 0) +
      (board.pileOrder.reserve ? 1 : 0) +
      (board.pileOrder.waste ? 1 : 0) +
      board.pileOrder.freecells.length +
      board.pileOrder.foundations.length
  );
  let effectiveTopCols = $derived(Math.max(colCount, topSlotCount));
  let slotWidthPx = $derived(
    Math.min(
      72,
      Math.floor(
        (boardWidth - 12 - (effectiveTopCols - 1) * (colCount >= 10 ? 3 : 4) - 6) /
          effectiveTopCols
      )
    )
  );
  let isCompact = $derived(colCount >= 10 && boardWidth < 680);
  let showAutoFinish = $derived(canAutoFinishSolitaire(board, rules as never));

  // Precompute movable & actionable cards for crisp visual affordance (especially Spider!)
  let movableCards = $derived.by(() => {
    const def = getSolitaireDefinition(gameId);
    const canPick = new Set<string>();
    const hasMove = new Set<string>();
    for (const colId of board.pileOrder.tableau) {
      const pile = board.piles[colId];
      for (let i = 0; i < pile.cards.length; i++) {
        const card = pile.cards[i];
        if (!card.faceUp) continue;
        if (def.canPickUp(board, colId, i, rules as never)) {
          canPick.add(card.id);
          if (gameId === 'spider') {
            const dests = getLegalDestinations(board, colId, i, rules as never);
            if (dests.some((d) => d.priority > 5)) {
              hasMove.add(card.id);
            }
          }
        }
      }
    }
    return { canPick, hasMove };
  });

  let lastTapCycle: {
    cardId: string;
    originPileId: string;
    originCardIndex: number;
    dests: string[];
    destIdx: number;
    currentPileId: string;
  } | null = $state(null);

  interface DragSession {
    pointerId: number;
    fromPileId: string;
    cardIndex: number;
    cards: Card[];
    startX: number;
    startY: number;
    x: number;
    y: number;
    vx: number;
    tilt: number;
    offsetX: number;
    offsetY: number;
    cardWidth: number;
    isDragging: boolean;
    legalTargets: Set<string>;
  }

  let drag: DragSession | null = $state(null);
  let hoveredTarget: string | null = $state(null);

  function computeCardOffsets(pile: Pile): number[] {
    if (pile.cards.length === 0) return [];
    const availH = Math.max(220, boardHeight - 135);
    const estCardW = Math.min(82, (boardWidth - 16 - (colCount - 1) * 4) / colCount);
    const estCardH = estCardW * 1.4;
    const maxStackH = Math.max(80, availH - estCardH);

    let faceDownCount = 0;
    let faceUpCount = 0;
    for (let i = 0; i < pile.cards.length - 1; i++) {
      if (pile.cards[i].faceUp) faceUpCount++;
      else faceDownCount++;
    }

    const baseDown = isCompact ? 7 : 10;
    const baseUp = isCompact ? 23 : 30;
    const needed = faceDownCount * baseDown + faceUpCount * baseUp;
    const scale = needed > maxStackH && needed > 0 ? maxStackH / needed : 1;

    const downStep = Math.max(4, Math.floor(baseDown * scale));
    const upStep = Math.max(13, Math.floor(baseUp * scale));

    const offsets: number[] = [];
    let y = 0;
    for (let i = 0; i < pile.cards.length; i++) {
      offsets.push(y);
      if (i < pile.cards.length - 1) {
        y += pile.cards[i].faceUp ? upStep : downStep;
      }
    }
    return offsets;
  }

  function handleCardPointerDown(e: PointerEvent, pileId: string, cardIndex: number) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const def = getSolitaireDefinition(gameId);
    if (!def.canPickUp(board, pileId, cardIndex, rules as never)) return;

    const el = e.currentTarget as HTMLElement;
    const rect = el.getBoundingClientRect();
    const dests = getLegalDestinations(board, pileId, cardIndex, rules as never);
    const legalTargets = new Set(dests.map((d) => d.pileId));

    el.setPointerCapture(e.pointerId);
    drag = {
      pointerId: e.pointerId,
      fromPileId: pileId,
      cardIndex,
      cards: board.piles[pileId].cards.slice(cardIndex),
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      vx: 0,
      tilt: 0,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top,
      cardWidth: rect.width,
      isDragging: false,
      legalTargets
    };
  }

  function handlePointerMove(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.isDragging && Math.hypot(dx, dy) > 7) {
      drag.isDragging = true;
      haptics.pickup();
    }
    const instVx = e.clientX - drag.x;
    drag.vx = drag.vx * 0.65 + instVx * 0.35;
    drag.tilt = Math.max(-7.5, Math.min(7.5, drag.vx * 0.48));
    drag.x = e.clientX;
    drag.y = e.clientY;

    if (drag.isDragging) {
      hoveredTarget = findDropTarget(e.clientX, e.clientY, drag.legalTargets);
    }
  }

  function findDropTarget(x: number, y: number, legalTargets: Set<string>): string | null {
    if (!boardEl) return null;
    const pileEls = boardEl.querySelectorAll<HTMLElement>('[data-pile-id]');
    let bestId: string | null = null;
    let bestDist = Infinity;

    for (const el of pileEls) {
      const id = el.dataset.pileId!;
      if (!legalTargets.has(id)) continue;
      const r = el.getBoundingClientRect();
      const pad = 18;
      if (x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad + 44) {
        const cx = (r.left + r.right) / 2;
        const cy = (r.top + r.bottom) / 2;
        const dist = Math.hypot(x - cx, y - cy);
        if (dist < bestDist) {
          bestDist = dist;
          bestId = id;
        }
      }
    }
    return bestId;
  }

  function handlePointerUp(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const session = drag;
    drag = null;
    const target = hoveredTarget;
    hoveredTarget = null;

    if (session.isDragging) {
      lastTapCycle = null;
      if (target && session.legalTargets.has(target)) {
        captureCardPositions();
        // Seed FLIP from exact finger release point so card glides smoothly into target pile
        const nextRects = new Map(prevRects);
        session.cards.forEach((c, idx) => {
          nextRects.set(c.id, {
            left: session.x - session.offsetX,
            top: session.y - session.offsetY + idx * (isCompact ? 20 : 26)
          });
        });
        prevRects = nextRects;
        haptics.drop();
        onMove({
          type: 'move',
          from: session.fromPileId,
          cardIndex: session.cardIndex,
          to: target
        });
      } else {
        haptics.illegal();
        sound.illegal();
      }
      return;
    }

    // Tap-to-move with destination cycling
    const tappedCard = session.cards[0];
    if (
      lastTapCycle &&
      onCycleTap &&
      lastTapCycle.cardId === tappedCard.id &&
      lastTapCycle.currentPileId === session.fromPileId &&
      lastTapCycle.dests.length > 1
    ) {
      captureCardPositions();
      const nextIdx = (lastTapCycle.destIdx + 1) % lastTapCycle.dests.length;
      const nextDest = lastTapCycle.dests[nextIdx];
      lastTapCycle = {
        ...lastTapCycle,
        destIdx: nextIdx,
        currentPileId: nextDest
      };
      haptics.drop();
      onCycleTap({
        type: 'move',
        from: lastTapCycle.originPileId,
        cardIndex: lastTapCycle.originCardIndex,
        to: nextDest
      });
      return;
    }

    const dests = getLegalDestinations(board, session.fromPileId, session.cardIndex, rules as never);
    if (dests.length > 0) {
      captureCardPositions();
      const chosen = dests[0].pileId;
      lastTapCycle = {
        cardId: tappedCard.id,
        originPileId: session.fromPileId,
        originCardIndex: session.cardIndex,
        dests: dests.map((d) => d.pileId),
        destIdx: 0,
        currentPileId: chosen
      };
      haptics.drop();
      if (board.piles[chosen]?.type === 'foundation') {
        sound.chime();
      }
      onMove({
        type: 'move',
        from: session.fromPileId,
        cardIndex: session.cardIndex,
        to: chosen
      });
    } else {
      lastTapCycle = null;
      haptics.illegal();
      sound.illegal();
      shakeCard(tappedCard.id);
    }
  }

  function handleStockTap() {
    lastTapCycle = null;
    const def = getSolitaireDefinition(gameId);
    if (def.canTapStock && def.canTapStock(board, rules as never)) {
      captureCardPositions();
      lastActionWasStock = true;
      haptics.tap();
      sound.flip();
      onMove({ type: 'stock' });
    } else {
      haptics.illegal();
      sound.illegal();
    }
  }

  function isHintSource(pileId: string, cardIndex: number): boolean {
    if (!activeHint) return false;
    if (activeHint.move.type === 'stock') return pileId === 'stock' || pileId === 'reserve';
    return activeHint.move.from === pileId && cardIndex >= activeHint.move.cardIndex;
  }

  function isHintTarget(pileId: string): boolean {
    if (!activeHint || activeHint.move.type === 'stock') return false;
    return activeHint.move.to === pileId;
  }

  function isDraggedCard(pileId: string, cardIndex: number): boolean {
    return Boolean(drag?.isDragging && drag.fromPileId === pileId && cardIndex >= drag.cardIndex);
  }
</script>

<svelte:window onpointermove={handlePointerMove} onpointerup={handlePointerUp} onpointercancel={handlePointerUp} />

<div
  class={['solitaire-board', isCompact && 'compact']}
  style:--slot-w={`${Math.max(30, slotWidthPx)}px`}
  bind:this={boardEl}
>
  <div class="top-row">
    <div class="top-left">
      {#if board.pileOrder.stock}
        <button
          class={['pile-slot', 'stock-slot', isHintSource('stock', 0) && 'hint-target']}
          onclick={handleStockTap}
          aria-label="Deal from stock"
        >
          {#if board.piles[board.pileOrder.stock].cards.length > 0}
            <CardView
              card={board.piles[board.pileOrder.stock].cards[board.piles[board.pileOrder.stock].cards.length - 1]}
              {fourColor}
              compact={isCompact}
            />
            <span class="pile-badge">{board.piles[board.pileOrder.stock].cards.length}</span>
          {:else}
            <div class="empty-slot">↺</div>
          {/if}
        </button>
      {/if}

      {#if board.pileOrder.reserve}
        <button
          class={['pile-slot', 'stock-slot', isHintSource('reserve', 0) && 'hint-target']}
          onclick={handleStockTap}
          aria-label="Deal reserve cards"
        >
          {#if board.piles[board.pileOrder.reserve].cards.length > 0}
            <CardView
              card={board.piles[board.pileOrder.reserve].cards[board.piles[board.pileOrder.reserve].cards.length - 1]}
              {fourColor}
              compact={isCompact}
            />
            <span class="pile-badge">{board.piles[board.pileOrder.reserve].cards.length}</span>
          {:else}
            <div class="empty-slot">✓</div>
          {/if}
        </button>
      {/if}

      {#if board.pileOrder.waste}
        <div class="pile-slot waste-slot" data-pile-id="waste">
          {#if board.piles[board.pileOrder.waste].cards.length > 0}
            {@const topIdx = board.piles[board.pileOrder.waste].cards.length - 1}
            {@const topCard = board.piles[board.pileOrder.waste].cards[topIdx]}
            <div
              class={['card-wrap', isDraggedCard('waste', topIdx) && 'ghost']}
              onpointerdown={(e) => handleCardPointerDown(e, 'waste', topIdx)}
              role="button"
              tabindex="0"
            >
              <div class="card-anim" data-card-id={topCard.id}>
                <CardView
                  card={topCard}
                  {fourColor}
                  compact={isCompact}
                  highlighted={isHintSource('waste', topIdx)}
                />
              </div>
            </div>
          {:else}
            <div class="empty-slot"></div>
          {/if}
        </div>
      {/if}

      {#each board.pileOrder.freecells as fcId (fcId)}
        <div
          class={[
            'pile-slot',
            drag?.isDragging && drag.legalTargets.has(fcId) && 'legal-target',
            hoveredTarget === fcId && 'hover-target',
            isHintTarget(fcId) && 'hint-target'
          ]}
          data-pile-id={fcId}
        >
          {#if board.piles[fcId].cards.length > 0}
            <div
              class={['card-wrap', isDraggedCard(fcId, 0) && 'ghost']}
              onpointerdown={(e) => handleCardPointerDown(e, fcId, 0)}
              role="button"
              tabindex="0"
            >
              <div class="card-anim" data-card-id={board.piles[fcId].cards[0].id}>
                <CardView
                  card={board.piles[fcId].cards[0]}
                  {fourColor}
                  compact={isCompact}
                  highlighted={isHintSource(fcId, 0)}
                />
              </div>
            </div>
          {:else}
            <div class="empty-slot">F</div>
          {/if}
        </div>
      {/each}
    </div>

    <div class="top-right">
      {#each board.pileOrder.foundations as fId (fId)}
        <div
          class={[
            'pile-slot',
            drag?.isDragging && drag.legalTargets.has(fId) && 'legal-target',
            hoveredTarget === fId && 'hover-target',
            isHintTarget(fId) && 'hint-target'
          ]}
          data-pile-id={fId}
        >
          {#if board.piles[fId].cards.length > 0}
            {@const topIdx = board.piles[fId].cards.length - 1}
            {@const topCard = board.piles[fId].cards[topIdx]}
            <div
              class={['card-wrap', isDraggedCard(fId, topIdx) && 'ghost']}
              onpointerdown={(e) => handleCardPointerDown(e, fId, topIdx)}
              role="button"
              tabindex="0"
            >
              <div class="card-anim" data-card-id={topCard.id}>
                <CardView
                  card={topCard}
                  {fourColor}
                  compact={isCompact}
                  highlighted={isHintSource(fId, topIdx)}
                />
              </div>
            </div>
          {:else}
            <div class="empty-slot">A</div>
          {/if}
        </div>
      {/each}

      {#if board.pileOrder.completed.length > 0}
        <div class="completed-strip" aria-label="Completed runs">
          {#each board.pileOrder.completed as cId (cId)}
            <div class={['completed-pip', board.piles[cId].cards.length === 13 && 'done']}>
              {board.piles[cId].cards.length === 13 ? '★' : ''}
            </div>
          {/each}
        </div>
      {/if}
    </div>
  </div>

  <div class="tableau-row" style:--cols={colCount}>
    {#each board.pileOrder.tableau as colId (colId)}
      {@const pile = board.piles[colId]}
      {@const offsets = computeCardOffsets(pile)}
      <div
        class={[
          'tableau-col',
          drag?.isDragging && drag.legalTargets.has(colId) && 'legal-target',
          hoveredTarget === colId && 'hover-target',
          isHintTarget(colId) && 'hint-target'
        ]}
        data-pile-id={colId}
      >
        <div class="empty-slot col-base"></div>
        {#each pile.cards as card, idx (card.id)}
          {@const lockedFaceUp = card.faceUp && !movableCards.canPick.has(card.id)}
          {@const spiderActionable = gameId === 'spider' && movableCards.hasMove.has(card.id)}
          <div
            class={[
              'tableau-card',
              isDraggedCard(colId, idx) && 'ghost',
              lockedFaceUp && 'locked-card',
              spiderActionable && 'spider-movable'
            ]}
            style:transform={`translate3d(0, ${offsets[idx] ?? 0}px, 0)`}
            style:z-index={idx + 1}
            onpointerdown={(e) => handleCardPointerDown(e, colId, idx)}
            role="button"
            tabindex="0"
          >
            <div class="card-anim" data-card-id={card.id}>
              <CardView
                {card}
                {fourColor}
                compact={isCompact}
                highlighted={isHintSource(colId, idx)}
              />
            </div>
          </div>
        {/each}
      </div>
    {/each}
  </div>

  {#if showAutoFinish}
    <button class="autofinish-btn pill-btn primary" onclick={onAutoFinish}>
      ✦ Auto-Finish
    </button>
  {/if}

  {#if drag?.isDragging}
    <div
      class="drag-layer"
      style:width={`${drag.cardWidth}px`}
      style:transform={`translate3d(${drag.x - drag.offsetX}px, ${drag.y - drag.offsetY}px, 0) rotate(${drag.tilt.toFixed(2)}deg) scale(1.045)`}
    >
      {#each drag.cards as card, i (card.id)}
        <div
          class="drag-card"
          style:transform={`translate3d(0, ${i * (isCompact ? 20 : 26)}px, 0)`}
        >
          <CardView {card} {fourColor} compact={isCompact} selected={true} lifted={true} />
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .solitaire-board {
    position: relative;
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    padding: 8px 6px 4px;
    gap: 10px;
    overflow: hidden;
    touch-action: none;
    background: var(--felt-bg);
  }

  .top-row {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 6px;
    flex-shrink: 0;
  }

  .top-left,
  .top-right {
    display: flex;
    align-items: flex-start;
    gap: 4px;
  }

  .pile-slot {
    width: var(--slot-w, clamp(34px, 11.4vw, 68px));
    aspect-ratio: 5 / 7;
    position: relative;
    border-radius: 8px;
    flex-shrink: 0;
  }

  .compact .pile-slot {
    width: var(--slot-w, clamp(30px, 8.8vw, 56px));
  }

  .empty-slot {
    width: 100%;
    height: 100%;
    border-radius: 8px;
    border: 1.5px solid rgba(255, 255, 255, 0.14);
    background: rgba(0, 0, 0, 0.24);
    box-shadow: inset 0 2px 6px rgba(0, 0, 0, 0.35);
    display: flex;
    align-items: center;
    justify-content: center;
    color: rgba(255, 255, 255, 0.32);
    font-size: 13px;
    font-weight: 700;
  }

  .col-base {
    aspect-ratio: 5 / 7;
    height: auto;
  }

  .pile-badge {
    position: absolute;
    bottom: 3px;
    right: 3px;
    background: rgba(0, 0, 0, 0.82);
    color: #fff;
    font-size: 10px;
    font-weight: 700;
    padding: 1px 5px;
    border-radius: 6px;
    pointer-events: none;
  }

  .completed-strip {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 4px;
    padding: 4px;
    background: rgba(0, 0, 0, 0.35);
    border: 1px solid rgba(255, 255, 255, 0.14);
    border-radius: 10px;
  }

  .completed-pip {
    width: 18px;
    height: 18px;
    border-radius: 4px;
    border: 1px solid rgba(255, 255, 255, 0.18);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 11px;
    color: var(--success);
  }

  .completed-pip.done {
    background: rgba(34, 197, 94, 0.24);
    border-color: var(--success);
  }

  .tableau-row {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
    gap: 4px;
  }

  .compact .tableau-row {
    gap: 2.5px;
  }

  .tableau-col {
    position: relative;
    height: 100%;
    border-radius: 8px;
  }

  .card-wrap {
    position: relative;
    width: 100%;
    height: 100%;
  }

  .card-anim {
    width: 100%;
    height: 100%;
    will-change: transform;
  }

  .tableau-card {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1), filter 160ms ease;
    will-change: transform;
  }

  /* Dim locked face-up cards (e.g., mixed-suit buried cards in Spider) so movable runs pop! */
  .tableau-card.locked-card {
    filter: brightness(0.75) saturate(0.72);
  }

  /* Subtle luminous top-edge glow on actionable movable Spider runs */
  .tableau-card.spider-movable .card-anim {
    border-radius: 6px;
    box-shadow: 0 -2px 0 rgba(56, 189, 248, 0.85), 0 0 10px rgba(56, 189, 248, 0.28);
  }

  .tableau-card.flying,
  .card-wrap.flying {
    z-index: 85 !important;
  }

  .ghost {
    opacity: 0;
    pointer-events: none;
  }

  .legal-target::after {
    content: '';
    position: absolute;
    inset: -2px;
    border-radius: 9px;
    border: 2px solid var(--accent);
    background: var(--accent-soft);
    pointer-events: none;
    z-index: 50;
  }

  .hover-target::after {
    border-color: var(--success);
    background: rgba(34, 197, 94, 0.25);
    box-shadow: 0 0 14px rgba(34, 197, 94, 0.35);
  }

  .hint-target::after {
    content: '';
    position: absolute;
    inset: -2px;
    border-radius: 9px;
    border: 2px solid var(--warning);
    background: rgba(245, 158, 11, 0.16);
    pointer-events: none;
    z-index: 50;
  }

  .drag-layer {
    position: fixed;
    top: 0;
    left: 0;
    pointer-events: none;
    z-index: 90;
    transform-origin: center 20%;
    will-change: transform;
  }

  .drag-card {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
  }

  .autofinish-btn {
    position: absolute;
    bottom: 14px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 60;
    box-shadow: 0 10px 28px rgba(59, 130, 246, 0.45);
    animation: floatPulse 1.8s ease-in-out infinite;
  }

  @keyframes floatPulse {
    0%, 100% {
      transform: translateX(-50%) translateY(0);
    }
    50% {
      transform: translateX(-50%) translateY(-3px);
    }
  }
</style>
