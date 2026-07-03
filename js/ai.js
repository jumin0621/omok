/**
 * Newjeans is Five Gomoku - 흑돌 AI
 * 기초 공격/방어형 가중치 알고리즘 (이벤트용 적당한 난이도)
 */
(function (global) {
  "use strict";

  var EMPTY = 0;
  var BLACK = 1;
  var WHITE = 2;
  var SIZE = 15;
  var CENTER = 7;

  var DIRS = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];

  var SCORE = {
    FIVE: 1000000,
    OPEN_FOUR: 50000,
    CLOSED_FOUR: 8000,
    OPEN_THREE: 5000,
    CLOSED_THREE: 800,
    OPEN_TWO: 400,
    CLOSED_TWO: 80,
    ONE: 10,
  };

  function inBounds(r, c) {
    return r >= 0 && r < SIZE && c >= 0 && c < SIZE;
  }

  function getCell(board, r, c) {
    if (!inBounds(r, c)) return -1;
    return board[r][c];
  }

  function cloneBoard(board) {
    return board.map(function (row) {
      return row.slice();
    });
  }

  /** 한 방향으로 연속 돌 수 + 양 끝 상태 분석 */
  function analyzeLine(board, r, c, dr, dc, player) {
    var count = 1;
    var openEnds = 0;

    var nr = r + dr;
    var nc = c + dc;
    while (getCell(board, nr, nc) === player) {
      count++;
      nr += dr;
      nc += dc;
    }
    if (getCell(board, nr, nc) === EMPTY) openEnds++;

    nr = r - dr;
    nc = c - dc;
    while (getCell(board, nr, nc) === player) {
      count++;
      nr -= dr;
      nc -= dc;
    }
    if (getCell(board, nr, nc) === EMPTY) openEnds++;

    return { count: count, openEnds: openEnds };
  }

  function lineScore(count, openEnds) {
    if (count >= 5) return SCORE.FIVE;
    if (count === 4) {
      return openEnds === 2 ? SCORE.OPEN_FOUR : openEnds === 1 ? SCORE.CLOSED_FOUR : 0;
    }
    if (count === 3) {
      return openEnds === 2 ? SCORE.OPEN_THREE : openEnds === 1 ? SCORE.CLOSED_THREE : 0;
    }
    if (count === 2) {
      return openEnds === 2 ? SCORE.OPEN_TWO : openEnds === 1 ? SCORE.CLOSED_TWO : 0;
    }
    if (count === 1 && openEnds >= 1) return SCORE.ONE;
    return 0;
  }

  /** 특정 위치에 돌을 놓았을 때 해당 플레이어 점수 */
  function evaluatePosition(board, r, c, player) {
    if (board[r][c] !== EMPTY) return 0;

    var total = 0;
    var i;

    for (i = 0; i < DIRS.length; i++) {
      var dr = DIRS[i][0];
      var dc = DIRS[i][1];
      var info = analyzeLine(board, r, c, dr, dc, player);
      total += lineScore(info.count, info.openEnds);
    }

    return total;
  }

  /** 해당 위치에 두면 5목 완성 여부 */
  function wouldWin(board, r, c, player) {
    if (board[r][c] !== EMPTY) return false;
    var i, info;
    for (i = 0; i < DIRS.length; i++) {
      info = analyzeLine(board, r, c, DIRS[i][0], DIRS[i][1], player);
      if (info.count >= 5) return true;
    }
    return false;
  }

  /** 즉시 승리 수 탐색 */
  function findWinningMove(board, player) {
    var r, c;
    for (r = 0; r < SIZE; r++) {
      for (c = 0; c < SIZE; c++) {
        if (board[r][c] !== EMPTY) continue;
        if (wouldWin(board, r, c, player)) {
          return { row: r, col: c };
        }
      }
    }
    return null;
  }

  /** 기존 돌 주변 후보만 탐색 (성능 + 자연스러운 수) */
  function getCandidateMoves(board) {
    var used = {};
    var moves = [];
    var hasStone = false;
    var r, c, dr, dc, nr, nc, key;

    for (r = 0; r < SIZE; r++) {
      for (c = 0; c < SIZE; c++) {
        if (board[r][c] !== EMPTY) {
          hasStone = true;
          for (dr = -2; dr <= 2; dr++) {
            for (dc = -2; dc <= 2; dc++) {
              nr = r + dr;
              nc = c + dc;
              if (!inBounds(nr, nc) || board[nr][nc] !== EMPTY) continue;
              key = nr + "," + nc;
              if (!used[key]) {
                used[key] = true;
                moves.push({ row: nr, col: nc });
              }
            }
          }
        }
      }
    }

    if (!hasStone) {
      return [{ row: CENTER, col: CENTER }];
    }

    return moves;
  }

  /** 중앙 가까울수록 보너스 (초반 자연스러운 배치) */
  function centerBonus(r, c) {
    var dist = Math.abs(r - CENTER) + Math.abs(c - CENTER);
    return Math.max(0, 14 - dist) * 3;
  }

  /**
   * AI 최적 수 계산
   * @param {number[][]} board
   * @returns {{ row: number, col: number }}
   */
  function getBestMove(board) {
    var winMove = findWinningMove(board, BLACK);
    if (winMove) return winMove;

    var blockMove = findWinningMove(board, WHITE);
    if (blockMove) return blockMove;

    var candidates = getCandidateMoves(board);
    var best = null;
    var bestScore = -Infinity;
    var i, move, r, c, attack, defense, score;

    for (i = 0; i < candidates.length; i++) {
      move = candidates[i];
      r = move.row;
      c = move.col;

      attack = evaluatePosition(board, r, c, BLACK);
      defense = evaluatePosition(board, r, c, WHITE);

      score = attack + defense * 0.92 + centerBonus(r, c);

      /* 열린 3목 이상은 추가 가중 */
      if (attack >= SCORE.OPEN_THREE) score += 500;
      if (defense >= SCORE.OPEN_THREE) score += 800;

      /* 가끔 실수하는 느낌 — 아주 낮은 확률로 2순위 선택 (이벤트 난이도) */
      if (score > bestScore) {
        bestScore = score;
        best = move;
      }
    }

    if (best && Math.random() < 0.06 && candidates.length > 1) {
      var sorted = candidates.slice().sort(function (a, b) {
        var sa =
          evaluatePosition(board, a.row, a.col, BLACK) +
          evaluatePosition(board, a.row, a.col, WHITE) * 0.92;
        var sb =
          evaluatePosition(board, b.row, b.col, BLACK) +
          evaluatePosition(board, b.row, b.col, WHITE) * 0.92;
        return sb - sa;
      });
      if (sorted[1]) return sorted[1];
    }

    return best || { row: CENTER, col: CENTER };
  }

  global.GomokuAI = {
    EMPTY: EMPTY,
    BLACK: BLACK,
    WHITE: WHITE,
    SIZE: SIZE,
    getBestMove: getBestMove,
    cloneBoard: cloneBoard,
  };
})(window);
