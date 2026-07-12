/**
 * Newjeans is Five Gomoku - 흑돌 AI
 * 쉬운 난이도: 즉시 5목 + 열린 3목만 방어 (닫힌 3목·2목은 무시)
 */
(function (global) {
	"use strict";

	var EMPTY = 0;
	var BLACK = 1;
	var WHITE = 2;
	var SIZE = 14;
	var CENTER = 7;

	var DIRS = [
		[0, 1],
		[1, 0],
		[1, 1],
		[1, -1],
	];

	var SCORE = {
		FIVE: 1000000,
		OPEN_FOUR: 12000,
		CLOSED_FOUR: 4000,
		OPEN_THREE: 800,
		CLOSED_THREE: 200,
		OPEN_TWO: 80,
		CLOSED_TWO: 20,
		ONE: 5,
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

	/** 한 방향으로 연속 돌 수 + 양 끝 상태 (착수 가정 포함) */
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
			return openEnds === 2
				? SCORE.OPEN_FOUR
				: openEnds === 1
					? SCORE.CLOSED_FOUR
					: 0;
		}
		if (count === 3) {
			return openEnds === 2
				? SCORE.OPEN_THREE
				: openEnds === 1
					? SCORE.CLOSED_THREE
					: 0;
		}
		if (count === 2) {
			return openEnds === 2
				? SCORE.OPEN_TWO
				: openEnds === 1
					? SCORE.CLOSED_TWO
					: 0;
		}
		if (count === 1 && openEnds >= 1) return SCORE.ONE;
		return 0;
	}

	/** 흑돌 공격 점수만 계산 */
	function evaluateAttack(board, r, c) {
		if (board[r][c] !== EMPTY) return 0;

		var total = 0;
		var i;

		for (i = 0; i < DIRS.length; i++) {
			var info = analyzeLine(board, r, c, DIRS[i][0], DIRS[i][1], BLACK);
			total += lineScore(info.count, info.openEnds);
		}

		return total;
	}

	function wouldWin(board, r, c, player) {
		if (board[r][c] !== EMPTY) return false;
		var i, info;
		for (i = 0; i < DIRS.length; i++) {
			info = analyzeLine(board, r, c, DIRS[i][0], DIRS[i][1], player);
			if (info.count >= 5) return true;
		}
		return false;
	}

	/** 즉시 5목이 되는 수만 탐색 */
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

	/**
	 * 열린 3목 위협 차단
	 * - 두면 열린 3목(_OOO_)이 되는 자리
	 * - 이미 열린 3목이 있어 두면 열린 4목이 되는 자리 (양쪽 끝)
	 * 닫힌 3목(한쪽만 뚫림)은 막지 않음
	 */
	function isOpenThreeThreat(board, r, c, player) {
		var i, info;
		for (i = 0; i < DIRS.length; i++) {
			info = analyzeLine(board, r, c, DIRS[i][0], DIRS[i][1], player);
			if (info.count === 3 && info.openEnds === 2) return true;
			if (info.count === 4 && info.openEnds === 2) return true;
		}
		return false;
	}

	function findOpenThreeBlock(board, player) {
		var r, c;
		for (r = 0; r < SIZE; r++) {
			for (c = 0; c < SIZE; c++) {
				if (board[r][c] !== EMPTY) continue;
				if (isOpenThreeThreat(board, r, c, player)) {
					return { row: r, col: c };
				}
			}
		}
		return null;
	}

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

	function centerBonus(r, c) {
		var dist = Math.abs(r - CENTER) + Math.abs(c - CENTER);
		return Math.max(0, 14 - dist);
	}

	/**
	 * AI 수 계산
	 * 1) 흑돌 즉시 5목
	 * 2) 백돌 즉시 5목 차단
	 * 3) 백돌 열린 3목만 차단 (닫힌 3목·2목은 무시)
	 * 4) 그 외는 흑돌 공격만
	 */
	function getBestMove(board) {
		var winMove = findWinningMove(board, BLACK);
		if (winMove) return winMove;

		var blockWin = findWinningMove(board, WHITE);
		if (blockWin) return blockWin;

		/* 열린 3목(_OOO_) 및 그 연장(열린 4목)만 방어 */
		var blockOpenThree = findOpenThreeBlock(board, WHITE);
		if (blockOpenThree) return blockOpenThree;

		var candidates = getCandidateMoves(board);
		if (!candidates.length) {
			return { row: CENTER, col: CENTER };
		}

		var scored = [];
		var i, move, attack, score;

		for (i = 0; i < candidates.length; i++) {
			move = candidates[i];
			attack = evaluateAttack(board, move.row, move.col);
			score = attack + centerBonus(move.row, move.col);
			scored.push({ row: move.row, col: move.col, score: score });
		}

		scored.sort(function (a, b) {
			return b.score - a.score;
		});

		if (scored.length > 1 && Math.random() < 0.12) {
			var pick = 1 + Math.floor(Math.random() * Math.min(3, scored.length - 1));
			return { row: scored[pick].row, col: scored[pick].col };
		}

		return { row: scored[0].row, col: scored[0].col };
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
