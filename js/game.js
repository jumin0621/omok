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
  var stoneCount = 0;

  var screens = {
    title: document.getElementById("screen-title"),
    game: document.getElementById("screen-game"),
  };

  var boardEl = document.getElementById("board");
  var turnLabel = document.getElementById("turn-label");
  var bgm = document.getElementById("bgm");
  var resultOverlay = document.getElementById("result-overlay");
  var resultWin = document.getElementById("result-win");
  var resultLose = document.getElementById("result-lose");
  var resultDraw = document.getElementById("result-draw");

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

  function hideResultOverlay() {
    if (!resultOverlay) return;
    resultOverlay.hidden = true;
    if (resultWin) resultWin.hidden = true;
    if (resultLose) resultLose.hidden = true;
    if (resultDraw) resultDraw.hidden = true;
  }

  function showResultOverlay(type) {
    if (!resultOverlay) return;
    hideResultOverlay();
    resultOverlay.hidden = false;
    if (type === "win" && resultWin) resultWin.hidden = false;
    if (type === "lose" && resultLose) resultLose.hidden = false;
    if (type === "draw" && resultDraw) resultDraw.hidden = false;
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

  function placeStone(r, c, color) {
    if (board[r][c] !== EMPTY) return false;

    board[r][c] = color;
    lastMove = { row: r, col: c, color: color };
    stoneCount++;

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

  function isBoardFull() {
    return stoneCount >= SIZE * SIZE;
  }

  function setBoardInteractive(enabled) {
    boardEl.querySelectorAll(".intersection").forEach(function (btn) {
      if (!btn.querySelector(".stone")) {
        btn.disabled = !enabled;
      }
    });
  }

  function endGame(result) {
    isGameOver = true;
    isAiThinking = false;
    setBoardInteractive(false);

    setTimeout(function () {
      showResultOverlay(result);
    }, 450);
  }

  function afterMove(r, c, color) {
    if (checkWin(r, c, color)) {
      if (color === WHITE) {
        setTurnLabel("5목! 승리!");
        endGame("win");
      } else {
        setTurnLabel("AI 승리...");
        endGame("lose");
      }
      return;
    }

    if (isBoardFull()) {
      setTurnLabel("바둑판이 가득 찼어요");
      endGame("draw");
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
      if (!move || board[move.row][move.col] !== EMPTY) {
        if (isBoardFull()) {
          endGame("draw");
        }
        return;
      }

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
    stoneCount = 0;

    hideResultOverlay();
    buildBoardDOM();
    showScreen("game");

    /* 백돌(플레이어) 선공 */
    isPlayerTurn = true;
    setBoardInteractive(true);
    setTurnLabel("당신(백돌) 차례");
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

    document.getElementById("btn-restart").addEventListener("click", resetGame);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
