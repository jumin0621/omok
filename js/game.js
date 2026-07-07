/**
 * Newjeans is Five Gomoku - 게임 메인 로직
 */
(function () {
  "use strict";

  var SIZE = GomokuAI.SIZE;
  var EMPTY = GomokuAI.EMPTY;
  var BLACK = GomokuAI.BLACK;
  var WHITE = GomokuAI.WHITE;

  var board = [];
  var whiteMoveIndex = 0;
  var blackMoveIndex = 0;
  var isPlayerTurn = false;
  var isGameOver = false;
  var isAiThinking = false;
  var lastMove = null;

  var screens = {
    title: document.getElementById("screen-title"),
    game: document.getElementById("screen-game"),
    win: document.getElementById("screen-win"),
    lose: document.getElementById("screen-lose"),
  };

  var boardEl = document.getElementById("board");
  var turnLabel = document.getElementById("turn-label");
  var bgm = document.getElementById("bgm");

  /* board.png 격자 영역 (이미지 대비 비율) */
  var GRID_INSET = {
    top: 0.0423,
    right: 0.0439,
    bottom: 0.0518,
    left: 0.0447,
  };

  var stoneDiameterCache = {};
  var maxStoneDiameter = 0;
  var stonesMeasured = false;

  function createEmptyBoard() {
    var b = [];
    var r;
    for (r = 0; r < SIZE; r++) {
      b.push(new Array(SIZE).fill(EMPTY));
    }
    return b;
  }

  function showScreen(name) {
    Object.keys(screens).forEach(function (key) {
      screens[key].classList.toggle("active", key === name);
    });
  }

  function playBgm() {
    if (!bgm) return;
    bgm.volume = 0.45;
    var promise = bgm.play();
    if (promise && promise.catch) {
      promise.catch(function () {
        /* 브라우저 자동재생 정책 — START 클릭 후 재시도됨 */
      });
    }
  }

  function stoneImagePath(color, index) {
    var folder = color === WHITE ? "white" : "black";
    var num = (index % 5) + 1;
    return "assets/images/stones/" + folder + "-" + num + ".png";
  }

  function gridPercent(index, maxIndex, start, end) {
    return (start + (index / maxIndex) * (1 - start - end)) * 100;
  }

  function updateBoardMetrics() {
    var w = boardEl.clientWidth;
    var gridW = w * (1 - GRID_INSET.left - GRID_INSET.right);
    var cell = gridW / (SIZE - 1);
    var ratio = window.innerWidth <= 480 ? 0.82 : 0.9;
    var stoneSize = cell * ratio;
    boardEl.style.setProperty("--stone-size", stoneSize + "px");
  }

  function measureStoneContent(src, cb) {
    var img = new Image();
    img.onload = function () {
      var canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      var ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0);
      var data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      var minX = canvas.width;
      var minY = canvas.height;
      var maxX = 0;
      var maxY = 0;
      var x;
      var y;
      var a;

      for (y = 0; y < canvas.height; y++) {
        for (x = 0; x < canvas.width; x++) {
          a = data[(y * canvas.width + x) * 4 + 3];
          if (a > 24) {
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
          }
        }
      }

      cb(Math.max(maxX - minX, maxY - minY) || canvas.width);
    };
    img.src = src;
  }

  function measureAllStones(cb) {
    var paths = [];
    var i;
    for (i = 1; i <= 5; i++) {
      paths.push("assets/images/stones/white-" + i + ".png");
      paths.push("assets/images/stones/black-" + i + ".png");
    }

    var pending = paths.length;
    maxStoneDiameter = 0;

    paths.forEach(function (src) {
      measureStoneContent(src, function (diameter) {
        stoneDiameterCache[src] = diameter;
        if (diameter > maxStoneDiameter) maxStoneDiameter = diameter;
        pending--;
        if (pending === 0) {
          stonesMeasured = true;
          cb();
        }
      });
    });
  }

  function getStoneScale(src) {
    if (!stonesMeasured || !stoneDiameterCache[src]) return 1;
    return maxStoneDiameter / stoneDiameterCache[src];
  }

  function setTurnLabel(text, thinking) {
    if (!turnLabel) return;
    turnLabel.textContent = text;
    turnLabel.classList.toggle("ai-thinking", !!thinking);
  }

  function bindBoardResize() {
    if (typeof ResizeObserver !== "undefined") {
      var ro = new ResizeObserver(updateBoardMetrics);
      ro.observe(boardEl);
    } else {
      window.addEventListener("resize", updateBoardMetrics);
    }
  }

  function buildBoardDOM() {
    boardEl.innerHTML = "";

    for (var r = 0; r < SIZE; r++) {
      for (var c = 0; c < SIZE; c++) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "intersection";
        btn.dataset.row = r;
        btn.dataset.col = c;
        btn.style.left =
          gridPercent(c, SIZE - 1, GRID_INSET.left, GRID_INSET.right) + "%";
        btn.style.top =
          gridPercent(r, SIZE - 1, GRID_INSET.top, GRID_INSET.bottom) + "%";
        btn.setAttribute("aria-label", "교차점 " + (r + 1) + "-" + (c + 1));
        btn.addEventListener("click", onIntersectionClick);
        boardEl.appendChild(btn);
      }
    }

    updateBoardMetrics();
  }

  function getIntersectionBtn(r, c) {
    return boardEl.querySelector(
      '.intersection[data-row="' + r + '"][data-col="' + c + '"]'
    );
  }

  function placeStone(r, c, color, animate) {
    if (board[r][c] !== EMPTY) return false;

    board[r][c] = color;
    lastMove = { row: r, col: c, color: color };

    var btn = getIntersectionBtn(r, c);
    if (!btn) return false;

    btn.disabled = true;

    var stoneIndex = color === WHITE ? whiteMoveIndex : blackMoveIndex;
    if (color === WHITE) whiteMoveIndex++;
    else blackMoveIndex++;

    var stone = document.createElement("div");
    stone.className = "stone";
    var img = document.createElement("img");
    var src = stoneImagePath(color, stoneIndex);
    img.src = src;
    img.alt = color === WHITE ? "백돌" : "흑돌";
    img.draggable = false;
    img.style.transform = "scale(" + getStoneScale(src) + ")";
    stone.appendChild(img);
    btn.appendChild(stone);

    highlightLastMove(r, c);

    return true;
  }

  function highlightLastMove(r, c) {
    boardEl.querySelectorAll(".stone.last").forEach(function (el) {
      el.classList.remove("last");
    });
    var btn = getIntersectionBtn(r, c);
    if (btn) {
      var s = btn.querySelector(".stone");
      if (s) s.classList.add("last");
    }
  }

  function checkWin(r, c, color) {
    var dirs = [
      [0, 1],
      [1, 0],
      [1, 1],
      [1, -1],
    ];

    for (var d = 0; d < dirs.length; d++) {
      var dr = dirs[d][0];
      var dc = dirs[d][1];
      var count = 1;

      var nr = r + dr;
      var nc = c + dc;
      while (
        nr >= 0 &&
        nr < SIZE &&
        nc >= 0 &&
        nc < SIZE &&
        board[nr][nc] === color
      ) {
        count++;
        nr += dr;
        nc += dc;
      }

      nr = r - dr;
      nc = c - dc;
      while (
        nr >= 0 &&
        nr < SIZE &&
        nc >= 0 &&
        nc < SIZE &&
        board[nr][nc] === color
      ) {
        count++;
        nr -= dr;
        nc -= dc;
      }

      if (count >= 5) return true;
    }
    return false;
  }

  function setBoardInteractive(enabled) {
    boardEl.querySelectorAll(".intersection").forEach(function (btn) {
      if (!btn.querySelector(".stone")) {
        btn.disabled = !enabled;
      }
    });
  }

  function endGame(winner) {
    isGameOver = true;
    setBoardInteractive(false);

    setTimeout(function () {
      if (winner === WHITE) {
        showScreen("win");
      } else {
        showScreen("lose");
      }
    }, 600);
  }

  function afterMove(r, c, color) {
    if (checkWin(r, c, color)) {
      if (color === WHITE) {
        setTurnLabel("5목! 승리!");
      } else {
        setTurnLabel("AI 승리...");
      }
      endGame(color);
      return;
    }

    if (color === WHITE) {
      isPlayerTurn = false;
      setBoardInteractive(false);
      aiTurn();
    } else {
      isPlayerTurn = true;
      isAiThinking = false;
      setBoardInteractive(true);
      setTurnLabel("당신(백돌) 차례");
    }
  }

  function aiTurn() {
    isAiThinking = true;
    setTurnLabel("흑돌 AI 생각 중...", true);

    setTimeout(function () {
      if (isGameOver) return;

      var move = GomokuAI.getBestMove(board);
      placeStone(move.row, move.col, BLACK);
      afterMove(move.row, move.col, BLACK);
    }, 450 + Math.random() * 350);
  }

  function onIntersectionClick(e) {
    if (isGameOver || !isPlayerTurn || isAiThinking) return;

    var btn = e.currentTarget;
    var r = parseInt(btn.dataset.row, 10);
    var c = parseInt(btn.dataset.col, 10);

    if (board[r][c] !== EMPTY) return;

    if (placeStone(r, c, WHITE)) {
      afterMove(r, c, WHITE);
    }
  }

  function resetGame() {
    board = createEmptyBoard();
    whiteMoveIndex = 0;
    blackMoveIndex = 0;
    isGameOver = false;
    isAiThinking = false;
    lastMove = null;

    buildBoardDOM();
    showScreen("game");

    /* 흑돌( AI ) 선공 */
    isPlayerTurn = false;
    setBoardInteractive(false);
    setTurnLabel("흑돌 AI 선공...");
    aiTurn();
  }

  function init() {
    measureAllStones(function () {
      buildBoardDOM();
      bindBoardResize();
    });

    document.getElementById("btn-start").addEventListener("click", function () {
      playBgm();
      resetGame();
    });

    document.getElementById("btn-restart-win").addEventListener("click", resetGame);
    document.getElementById("btn-restart-lose").addEventListener("click", resetGame);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
