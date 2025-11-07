/* MathQuest Final Edition — script.js
   Geliştirilmiş son sürüm (konfeti, robot diyalog, ses düzeltmesi)
*/

document.addEventListener("DOMContentLoaded", () => {
  // ----------------- Elemanlar -----------------
  const qtext = document.getElementById("qtext");
  const choicesEl = document.getElementById("choices");
  const timerEl = document.getElementById("timer");
  const messageEl = document.getElementById("message");
  const statScore = document.getElementById("stat-score");
  const statCoins = document.getElementById("stat-coins");
  const statLives = document.getElementById("stat-lives");
  const hintBtn = document.getElementById("hintBtn");
  const nextBtn = document.getElementById("nextBtn");
  const menuBtn = document.getElementById("menuBtn");
  const themeBtns = document.querySelectorAll(".theme-btn");
  const modeOverlay = document.getElementById("modeOverlay");
  const marketModal = document.getElementById("marketModal");
  const marketBtn = document.getElementById("marketBtn");
  const closeMarket = document.getElementById("closeMarket");
  const scene = document.getElementById("scene");
  const robotAvatar = document.getElementById("robotAvatar");
  const speech = document.getElementById("speech");
  const robotAudio = document.getElementById("robotAudio");
  const buyLife = document.getElementById("buyLife");
  const buyXP = document.getElementById("buyXP");
  const buyVoice = document.getElementById("buyVoice");
  const buyAvatar = document.getElementById("buyAvatar");
  const coopBtn = document.getElementById("coopBtn");
  const progressRow = document.getElementById("progressRow");

  // ----------------- Durum -----------------
  const STORAGE_KEY = "mathquest_final_state";
  const START_LIVES = 5;
  const QUESTIONS_PER_LEVEL = 5;

  let state = {
    score: 0,
    coins: 0,
    lives: START_LIVES,
    level: 1,
    qIdx: 0,
    theme: "space",
    unlocked: 1,
    mode: null,
  };

  // ----------------- Yardımcılar -----------------
  function save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }
  function load() {
    const s = localStorage.getItem(STORAGE_KEY);
    if (s) Object.assign(state, JSON.parse(s));
    updateStats();
  }
  function rand(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function updateStats() {
    statScore.textContent = `⭐ Skor: ${state.score}`;
    statCoins.textContent = `🪙 Coin: ${state.coins}`;
    statLives.textContent = `❤️ Can: ${state.lives}`;
  }

  // ----------- Konuşma ve ses kontrolü -----------
  function speak(text, play = false) {
    speech.textContent = text;
    speech.style.opacity = 1;
    clearTimeout(speech._t);
    speech._t = setTimeout(() => (speech.style.opacity = 0), 3000);

    // Ses kontrol: önce dursun, sonra başlasın
    try {
      robotAudio.pause();
      robotAudio.currentTime = 0;
      if (play) {
        robotAudio.play().catch(() => {});
        setTimeout(() => robotAudio.pause(), 2500); // max 2.5sn oynat
      }
    } catch {}
  }

  // Robot üzerine tıklama: rastgele cümle
  const robotLines = [
    "Matematik harika, değil mi?",
    "Yeni seviye seni bekliyor!",
    "Coin kazanmaya devam!",
    "Yanlışlar öğretir, dene bakalım!",
    "Rakamlar senin dostun.",
  ];
  robotAvatar.onclick = () => {
    const line = robotLines[rand(0, robotLines.length - 1)];
    speak(line, true);
  };

  // ----------- Konfeti efekti -----------
  function confettiBurst() {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    canvas.style.position = "fixed";
    canvas.style.left = 0;
    canvas.style.top = 0;
    canvas.style.pointerEvents = "none";
    canvas.style.zIndex = 9999;
    document.body.appendChild(canvas);

    const pieces = Array.from({ length: 120 }, () => ({
      x: rand(0, canvas.width),
      y: rand(-40, canvas.height / 2),
      size: rand(6, 12),
      color: `hsl(${rand(0, 360)}, 90%, 60%)`,
      speed: rand(2, 6),
    }));

    let frame = 0;
    const interval = setInterval(() => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      pieces.forEach((p) => {
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.size, p.size);
        p.y += p.speed;
        if (p.y > canvas.height) p.y = -10;
      });
      frame++;
      if (frame > 80) {
        clearInterval(interval);
        document.body.removeChild(canvas);
      }
    }, 16);
  }

  // ----------------- Soru üretimi -----------------
  function genQuestion() {
    const a = rand(1, 8 + state.level);
    const b = rand(1, 8 + state.level);
    const ops = ["+", "-", "×"];
    const op = ops[(state.level + state.qIdx) % 3];
    let ans = op === "+" ? a + b : op === "-" ? a - b : a * b;
    if (ans < 0) ans = 0;
    const choices = new Set([ans]);
    while (choices.size < 4) {
      choices.add(ans + rand(-3, 3) || 1);
    }
    const arr = [...choices].sort(() => Math.random() - 0.5);
    return {
      text: `${a} ${op} ${b} = ?`,
      answer: ans,
      choices: arr,
      hint:
        op === "+"
          ? `${a} ile ${b} toplanır.`
          : op === "-"
          ? `${b} sayısı ${a}'dan çıkarılır.`
          : `${a} kere ${b} kadar çarpılır.`,
    };
  }

  // ----------------- Oyun -----------------
  let currentQ = null,
    timer = null,
    timeLeft = 0;

  function startMode(mode) {
    state.mode = mode;
    modeOverlay.style.display = "none";
    speak("Hazırsan başlayalım!", true);
    nextQuestion();
  }

  function startTimer(sec = 30) {
    clearInterval(timer);
    timeLeft = sec;
    updateTimer();
    timer = setInterval(() => {
      timeLeft--;
      updateTimer();
      if (timeLeft <= 0) {
        clearInterval(timer);
        handleWrong("Süre doldu!");
      }
    }, 1000);
  }

  function updateTimer() {
    timerEl.textContent = `⏱ ${timeLeft}s`;
  }

  function renderQuestion(q) {
    qtext.textContent = q.text;
    choicesEl.innerHTML = "";
    q.choices.forEach((c) => {
      const btn = document.createElement("div");
      btn.className = "choice";
      btn.textContent = c;
      btn.onclick = () => checkAnswer(c, btn);
      choicesEl.appendChild(btn);
    });
  }

  function checkAnswer(choice, btn) {
    if (Number(choice) === currentQ.answer) handleCorrect(btn);
    else handleWrong("Yanlış cevap!");
  }

  function handleCorrect(btn) {
    btn.style.background = "linear-gradient(135deg,#00ffcc,#00b894)";
    btn.style.color = "#fff";
    speak("Doğru!", true);
    confettiBurst();
    state.score += 100;
    state.coins += 10;
    updateStats();
    messageEl.textContent = "✅ Doğru!";
    setTimeout(() => {
      messageEl.textContent = "";
      nextQuestion();
    }, 1500);
  }

  function handleWrong(reason) {
    speak("Yanlış!", true);
    state.lives--;
    updateStats();
    choicesEl.classList.add("shake");
    setTimeout(() => choicesEl.classList.remove("shake"), 400);
    messageEl.textContent = reason;
    if (state.lives <= 0) {
      setTimeout(gameOver, 1000);
      return;
    }
    setTimeout(() => {
      messageEl.textContent = "";
      nextQuestion();
    }, 1000);
  }

  function gameOver() {
    speak("Oyun bitti! Skor kaydedildi.", true);
    modeOverlay.style.display = "flex";
    state.lives = START_LIVES;
    save();
  }

  function nextQuestion() {
    currentQ = genQuestion();
    renderQuestion(currentQ);
    startTimer(30);
    state.qIdx++;
    if (state.qIdx >= QUESTIONS_PER_LEVEL) {
      state.level++;
      state.qIdx = 0;
      speak("Seviye atladın! 🎉", true);
      confettiBurst();
      updateProgress();
    }
    save();
  }

  // ----------------- Tema -----------------
  function applyTheme(t) {
    state.theme = t;
    scene.className = `scene ${t}`;
    save();
  }
  document.querySelectorAll(".theme-btn").forEach((btn) =>
    btn.addEventListener("click", () => {
      document.querySelectorAll(".theme-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      applyTheme(btn.dataset.theme);
    })
  );

  // ----------------- Market -----------------
  function showMarket() {
    marketModal.setAttribute("aria-hidden", "false");
  }
  function hideMarket() {
    marketModal.setAttribute("aria-hidden", "true");
  }
  marketBtn.onclick = showMarket;
  closeMarket.onclick = hideMarket;

  buyLife.onclick = () => {
    if (state.coins < 20) return speak("Coin yetersiz!");
    state.coins -= 20;
    state.lives++;
    speak("1 can satın alındı!");
    updateStats();
    save();
  };
  buyXP.onclick = () => {
    if (state.coins < 40) return speak("Coin yetersiz!");
    state.coins -= 40;
    state.score += 50;
    speak("50 XP satın alındı!");
    updateStats();
    save();
  };
  buyVoice.onclick = () => {
    if (state.coins < 50) return speak("Coin yetersiz!");
    state.coins -= 50;
    speak("Ses paketi aktif!", true);
    save();
  };
  buyAvatar.onclick = () => {
    if (state.coins < 30) return speak("Coin yetersiz!");
    state.coins -= 30;
    speak("Avatar yenilendi!");
    robotAvatar.src = "avatar.png";
    save();
  };

  // ----------------- Co-op Simülasyonu -----------------
  coopBtn.onclick = () => {
    const code = Math.random().toString(36).substring(2, 8).toUpperCase();
    navigator.clipboard.writeText(code).catch(() => {});
    alert("Davet kodu: " + code);
    speak("Davet kodu kopyalandı: " + code);
  };

  // ----------------- İpucu -----------------
  hintBtn.onclick = () => {
    if (state.coins < 10) return speak("Yetersiz coin!");
    state.coins -= 10;
    speak("İpucu: " + currentQ.hint);
    updateStats();
  };

  nextBtn.onclick = () => {
    handleCorrect(document.createElement("div"));
  };
  menuBtn.onclick = () => {
    modeOverlay.style.display = "flex";
  };

  // ----------------- Seviye yolu -----------------
  function updateProgress() {
    progressRow.innerHTML = "";
    for (let i = 1; i <= 6; i++) {
      const n = document.createElement("div");
      n.className = "node";
      if (i > state.level) n.classList.add("locked");
      n.textContent = i;
      progressRow.appendChild(n);
      if (i < 6) {
        const p = document.createElement("div");
        p.className = "path";
        progressRow.appendChild(p);
      }
    }
  }

  // ----------------- Başlat -----------------
  function init() {
    load();
    applyTheme(state.theme);
    updateProgress();
    modeOverlay.style.display = "flex";
    speak("Hoş geldin! Bir mod seç.", true);
  }

  document.getElementById("mode-normal").onclick = () => startMode("normal");
  document.getElementById("mode-timerace").onclick = () => startMode("timerace");
  document.getElementById("mode-infinite").onclick = () => startMode("infinite");

  init();
});
