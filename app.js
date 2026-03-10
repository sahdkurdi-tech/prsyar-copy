// ==========================================
// ١. ڕێکخستنی سەرەتایی
// ==========================================
const soundTick = new Audio('sounds/tick.mp3');
const soundCorrect = new Audio('sounds/correct.mp3');
const soundWrong = new Audio('sounds/wrong.mp3');

soundTick.volume = 0.5;
soundCorrect.volume = 0.6;
soundWrong.volume = 0.4;

const urlParams = new URLSearchParams(window.location.search);
const isSpectating = urlParams.get('spectate') === 'true';

let currentUser = null;
let questions = [];

// گۆڕاوەکان بۆ کۆنتڕۆڵکردن
let timerTimeout = null;    
let timerInterval = null;   
let lobbyInterval = null; 
let myAnswers = new Set(); 
let gameState = null;
let lastQId = null;

let isWaitingForTimer = false; 
let hasAnsweredCurrentQ = false;

let unsubQuestions = null;
let unsubConfig = null;
let unsubAnswers = null;

// ==========================================
// ٢. چاودێری کردنی بەکارهێنەر (Auth)
// ==========================================
auth.onAuthStateChanged(async (user) => {
    if (user) {
        currentUser = user;

        startHeartbeat();
        
        // پشکنینی ئەوەی ئایا ئەم کەسە ئەدمینە؟
        try {
            const userDoc = await db.collection('users').doc(user.uid).get();
            if (userDoc.exists) {
                const userData = userDoc.data();
                
                // >>>>>> گۆڕانکاری گرنگ: ئەگەر ئەدمین بوو، بچۆ بۆ پەنێڵی ئەدمین <<<<<<
                if (userData.isAdmin === true) {
                    window.location.href = "admin.html";
                    return;
                }

                updateUI(userData.name, userData.photoURL);
            }
        } catch(e) { console.log("Error fetching user data", e); }
        
        showView('view-lobby');
        listenToGame(); 
    } else {
        stopListening();
        showView('view-login');
        checkLockedDevice();
    }
});

function checkLockedDevice() {
    const savedName = localStorage.getItem('locked_username');
    if (savedName) {
        const nameInput = document.getElementById('username-login');
        const msg = document.getElementById('error-msg');
        
        if(nameInput) {
            nameInput.value = savedName;
            // تێبینی: ئەگەر ئەدمین بیت و پێشتر وەک یاریزان چوو بێتیتە ژوورەوە،
            // ڕەنگە ئەمە بێزارکەر بێت. دەتوانیت دوگمەیەک دابنێیت بۆ Clear.
            // بەڵام بۆ ئێستا وەک خۆی دەهێڵینەوە.
            nameInput.disabled = true;
            nameInput.classList.add('opacity-50', 'cursor-not-allowed');
            
            if(msg) {
                msg.innerText = `بەخێربێیتەوە (${savedName}). تکایە پاسۆردەکەت بنووسە.`;
                msg.classList.remove('hidden');
                msg.classList.remove('text-red-400');
                msg.classList.add('text-amber-400');
            }
        }
    }
}

// ==========================================
// ٣. لۆجیکی یاری
// ==========================================
function stopListening() {
    if (unsubQuestions) unsubQuestions();
    if (unsubConfig) unsubConfig();
    if (unsubAnswers) unsubAnswers();
}

// لەناو app.js لە سەرەتای فانکشنی listenToGame
function listenToGame() {
    stopListening(); 

    // >>>>> کۆتایی بەشە نوێیەکە <<<<<
    unsubQuestions = db.collection('questions').orderBy('order').onSnapshot(snap => {
        questions = snap.docs.map(d => ({id: d.id, ...d.data()}));
        checkGameStatus();
    });
    
    unsubConfig = db.collection('config').doc('state').onSnapshot(doc => {
        gameState = doc.data();
        checkGameStatus();
    });

    if (currentUser) {
        unsubAnswers = db.collection('answers')
          .where('uid', '==', currentUser.uid)
          .onSnapshot(snap => {
              myAnswers = new Set(snap.docs.map(d => d.data().qId));
              if (!isWaitingForTimer) checkGameStatus();
          });
    }
}

function checkGameStatus() {
    if (isWaitingForTimer) return;
    if (!gameState || !questions.length) return;

    const statusText = document.getElementById('status-text');
    const countdownEl = document.getElementById('countdown');
    const now = Date.now();
    const startTime = gameState.startTime || 0;

    // ١. ئەگەر یارییەکە لە دۆخی چاوەڕوانیدا بوو (ڕیسێت کرابوو)
    if (gameState.status === 'waiting') {
        stopTimerAndSounds();
        if(lobbyInterval) clearInterval(lobbyInterval);
        
        // --- پاککردنەوەی تەواوەتی میمۆری یارییەکە ---
        myAnswers = new Set(); // وەڵامە کۆنەکان بسڕەوە
        lastQId = null;        // ناسنامەی دواین پرسیار لادە
        
        // سڕینەوەی کاتە سەیڤکراوەکانی ناو localStorage
        Object.keys(localStorage).forEach(key => {
            if (key.startsWith('q_start_')) {
                localStorage.removeItem(key);
            }
        });
        // ----------------------------------------

        statusText.innerText = "چاوەڕێی ئەدمینین...";
        statusText.className = "text-xl font-bold text-emerald-400 animate-pulse";
        countdownEl.innerText = "";
        showView('view-lobby');
        return;
    }

    // ٢. ئەگەر یارییەکە ئەکتیڤ بوو بەڵام هێشتا کاتی دەستپێکردنی نەهاتووە
    if (gameState.status === 'active' && (startTime - now) > 1000) {
        stopTimerAndSounds();
        showView('view-lobby');
        if(lobbyInterval) clearInterval(lobbyInterval);
        updateLobbyCountdown(startTime); 
        lobbyInterval = setInterval(() => { updateLobbyCountdown(startTime); }, 1000);
        return;
    }

    // ٣. دەستپێکردنی یاری (کاتەکە گەیشتووە)
    if (gameState.status === 'active') {
        if(lobbyInterval) clearInterval(lobbyInterval); 
        
        // گەڕان بەدوای ئەو پرسیارەی کە هێشتا وەڵام نەدراوە لەم گەڕەدا
        const nextQuestion = questions.find(q => !myAnswers.has(q.id));
        
        if (nextQuestion) {
            renderQuestion(nextQuestion);
        } else {
            // ئەگەر هیچ پرسیارێک نەما وەڵامی بدات، ئەنجامەکان پشان بدە
            stopTimerAndSounds();
            showView('view-results');
            loadLeaderboard();
        }
    }
}

function updateLobbyCountdown(startTime) {
    const now = Date.now();
    const diff = startTime - now;
    const statusText = document.getElementById('status-text');
    const countdownEl = document.getElementById('countdown');

    if (diff <= 0) {
        clearInterval(lobbyInterval);
        checkGameStatus();
        return;
    }

    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((diff % (1000 * 60)) / 1000);

    let timeString = "";
    if (days > 0) timeString = `${days} ڕۆژ : ${hours} کاتژمێر`;
    else if (hours > 0) timeString = `${hours}:${minutes < 10 ? '0'+minutes : minutes}:${seconds < 10 ? '0'+seconds : seconds}`;
    else timeString = `${minutes}:${seconds < 10 ? '0'+seconds : seconds}`;

    statusText.innerText = "یاری دەستپێدەکات دوای:";
    statusText.className = "text-xl font-bold text-amber-400";
    countdownEl.className = days > 0 ? "text-2xl font-black text-white mt-2 font-mono" : "text-4xl font-black text-white mt-2 font-mono";
    countdownEl.innerText = timeString;
}

function stopTimerAndSounds() {
    // ١. پاککردنەوەی تایمەرەکان
    if(timerTimeout) clearTimeout(timerTimeout);
    if(timerInterval) clearInterval(timerInterval);
    
    // ٢. وەستاندنی دەنگی تەقە تەق (Tick)
    soundTick.pause();
    soundTick.currentTime = 0;

    // ٣. >>> زیادکراو: وەستاندنی دەنگی هەڵە و ڕاست <<<
    // ئەمە وادەکات ئەگەر دەنگەکەش دەستی پێکردبێت، یەکسەر بیبڕێت
    soundWrong.pause();
    soundWrong.currentTime = 0;
    
    soundCorrect.pause();
    soundCorrect.currentTime = 0;
}
// ==========================================
// ٤. نیشاندانی پرسیار
// ==========================================

function renderQuestion(q) {
    if(lastQId === q.id && !document.getElementById('view-quiz').classList.contains('hidden')) return;
    
    lastQId = q.id;
    hasAnsweredCurrentQ = false;
    isWaitingForTimer = false;
    
    showView('view-quiz');
    
    document.getElementById('q-text').innerText = q.text;
    const div = document.getElementById('opts-container');
    div.innerHTML = '';
    
    stopTimerAndSounds();

    const bar = document.getElementById('time-bar');
    const timerText = document.getElementById('timer-text');

    // --- بەشی نوێ: ڕێگریکردن لە فێڵی ڕیفرێش (Reload Protection) ---
    let actualDuration = q.duration;
    
// --- بەشی نوێ: چارەسەری بنبڕی کێشەی ڕیفرێش ---
    if (q.duration > 0) {
        // لێرەدا کاتی دەستپێکردنی یارییەکە دەکەینە بەشێک لە ناوی فایلەکە
        // بەمەش دڵنیادەبینەوە کە ئەم کاتە تەنها هی ئەم یارییەی ئێستایە
        // ئەگەر یارییەکە ڕیسێت بکرێت، startTime دەگۆڕێت و کاتەکە تێکەڵ نابێت
        const sessionKey = gameState && gameState.startTime ? `_${gameState.startTime}` : '';
        const storageKey = `q_start_${q.id}${sessionKey}`;
        
        const savedStartTime = localStorage.getItem(storageKey);
        const now = Date.now();

        if (savedStartTime) {
            // ئەگەر پێشتر ئەم پرسیارە لەم یارییەدا کرابێتەوە
            const passedSeconds = Math.floor((now - parseInt(savedStartTime)) / 1000);
            actualDuration = q.duration - passedSeconds;

            // ئەگەر کات بەسەرچوو، با سفر بێت نەک ژمارەی نێگەتیڤ
            if (actualDuration <= 0) {
                actualDuration = 0; 
            }
        } else {
            // ئەگەر یەکەم جاری بێت، کاتەکەی سەیڤ بکە بە ناوی ئەم یارییەوە
            localStorage.setItem(storageKey, now.toString());
        }
    }
    // ----------------------------------------------------    // ----------------------------------------------------------------

    if (q.duration > 0) {
        bar.parentElement.classList.remove('hidden');
        timerText.classList.remove('hidden');
        
        if (actualDuration <= 0) {
            // ئەگەر ڕیفرێشی کرد و کاتی نەمابوو، یەکسەر هەژماری بکە بە کات تەواوبوون
            bar.style.width = "0%";
            timerText.innerText = "0";
            timerText.classList.add('text-red-500');
            handleTimeOut(q);
        } else {
            bar.style.transition = 'none';
            
            // ڕێکخستنی درێژی هێڵی کاتەکە بەپێی ئەو کاتەی ماوە
            const widthPercent = (actualDuration / q.duration) * 100;
            bar.style.width = `${widthPercent}%`;
            bar.className = "timer-bar-fill h-full bg-gradient-to-r from-amber-500 to-orange-600 w-full rounded-full shadow-[0_0_20px_rgba(245,158,11,0.4)]";
            
            setTimeout(() => {
                bar.style.transition = `width ${actualDuration}s linear`;
                bar.style.width = "0%";
            }, 50);

            let secondsLeft = actualDuration;
            timerText.innerText = secondsLeft;
            
            timerInterval = setInterval(() => {
                secondsLeft--;
                timerText.innerText = secondsLeft;
                
                if(secondsLeft <= 5 && secondsLeft > 0 && !hasAnsweredCurrentQ) {
                    soundTick.currentTime = 0;
                    soundTick.play().catch(e => {});
                    timerText.classList.add('text-red-500');
                    timerText.classList.remove('text-amber-400');
                } else {
                    timerText.classList.remove('text-red-500');
                    timerText.classList.add('text-amber-400');
                }

                if (secondsLeft <= 0) {
                    clearInterval(timerInterval);
                    soundTick.pause();
                }
            }, 1000);

            timerTimeout = setTimeout(() => {
                clearInterval(timerInterval);
                handleTimeOut(q);
            }, actualDuration * 1000);
        }

    } else {
        bar.parentElement.classList.add('hidden');
        timerText.classList.add('hidden');
    }

    q.options.forEach((opt, idx) => {
        const btn = document.createElement('button');
        btn.innerHTML = `<span><span class="opacity-50 ml-2">${idx+1}.</span> ${opt}</span>`;
        btn.className = "quiz-opt-btn";
        
        if (isSpectating) {
            btn.disabled = true;
            btn.classList.add('opacity-75', 'cursor-not-allowed');
        } else {
            // ئەگەر ڕیفرێشی کرد و کاتی نەمابوو با نەتوانێت کلیک بکات
            if (q.duration > 0 && actualDuration <= 0) {
                btn.disabled = true;
            } else {
                btn.onclick = () => submitAnswer(q, idx, btn);
            }
        }
        div.appendChild(btn);
    });
}

async function handleTimeOut(q) {
    stopTimerAndSounds(); 

    // --- بەشی نوێ: ڕێگریکردن لە دەنگی هەڵە کاتی ڕیسێت ---
    // ئەگەر ئەدمین یارییەکەی ڕیسێت کردبێت (واتە status بووبێتە waiting)،
    // ئەوا هیچ مەکە و بچۆ دەرەوە.
    if (!gameState || gameState.status !== 'active') {
        return;
    }
    // ----------------------------------------------------

    if (!hasAnsweredCurrentQ) {
        soundWrong.play();
        const container = document.getElementById('opts-container');
        const allBtns = container.querySelectorAll('button');
        const correctAnswerIndex = parseInt(q.correctIndex);
        
        allBtns.forEach((b, index) => {
            b.disabled = true;
            b.classList.remove('quiz-correct', 'quiz-wrong', 'quiz-dim');
            if (index === correctAnswerIndex) {
                b.classList.add('quiz-correct');
                if(!b.querySelector('.fa-check')) b.insertAdjacentHTML('beforeend', ' <i class="fa-solid fa-check"></i>');
            } else {
                b.classList.add('quiz-dim');
            }
        });

        await sendAnswerToFirebase(q.id, 0, -1);
    }
    isWaitingForTimer = false;
    checkGameStatus();
}

async function submitAnswer(q, idx, btn) {
    if(isSpectating) return;
    hasAnsweredCurrentQ = true;
    
    if(q.duration > 0) {
        isWaitingForTimer = true;
        soundTick.pause(); 
    } else {
        stopTimerAndSounds();
    }

    const container = document.getElementById('opts-container');
    const allBtns = container.querySelectorAll('button');
    const correctAnswerIndex = parseInt(q.correctIndex);
    const selectedAnswerIndex = parseInt(idx);

    if (selectedAnswerIndex === correctAnswerIndex) {
        soundCorrect.currentTime = 0;
        soundCorrect.play();
    } else {
        soundWrong.currentTime = 0;
        soundWrong.play();
    }

    // --- بەشی نوێی خاڵبەندی و ئەنیمەیشن ---
    let score = 0;
    
    if (selectedAnswerIndex === correctAnswerIndex) {
        score = 10; // خاڵی بنچینە
        
        if (q.duration > 0) {
            let timeLeft = parseInt(document.getElementById('timer-text').innerText) || 0;
            score += timeLeft; // خاڵی خێرایی
        }
        
        // دروستکردنی ئەنیمەیشنی خاڵەکان
        btn.style.overflow = 'visible'; // بۆ ئەوەی ئەنیمەیشنەکە لە دەرەوەی دوگمەکەش ببینرێت
        const popup = document.createElement('div');
        popup.innerText = `+${score}`;
        popup.className = 'score-popup';
        btn.appendChild(popup);
    }
    // ------------------------------------

    allBtns.forEach((b, index) => {
        b.disabled = true; 
        b.className = "quiz-opt-btn"; 
        if (index === correctAnswerIndex) {
            b.classList.add('quiz-correct');
            if(!b.querySelector('.fa-check')) b.insertAdjacentHTML('beforeend', ' <i class="fa-solid fa-check"></i>');
        } else if (index === selectedAnswerIndex && selectedAnswerIndex !== correctAnswerIndex) {
            b.classList.add('quiz-wrong');
            if(!b.querySelector('.fa-xmark')) b.insertAdjacentHTML('beforeend', ' <i class="fa-solid fa-xmark"></i>');
        } else {
            b.classList.add('quiz-dim');
        }
    });

    await sendAnswerToFirebase(q.id, score, selectedAnswerIndex);

    if(q.duration === 0) {
        setTimeout(() => {
            isWaitingForTimer = false;
            checkGameStatus();
        }, 2000);
    }
}

async function sendAnswerToFirebase(qId, score, selectedIdx) {
    let nameToSend = "Unknown";
    const nameEl = document.getElementById('display-name');
    if(nameEl && nameEl.innerText) nameToSend = nameEl.innerText;
    else if(currentUser && currentUser.displayName) nameToSend = currentUser.displayName;
    
    const idxToSend = (selectedIdx === undefined || selectedIdx === null) ? -1 : selectedIdx;

    await db.collection('answers').doc(`${currentUser.uid}_${qId}`).set({
        uid: currentUser.uid,
        name: nameToSend,
        qId: qId,
        score: score,
        selectedIdx: idxToSend,
        timestamp: firebase.firestore.FieldValue.serverTimestamp()
    });
}

// ==========================================
// ٥. بەڕێوەبردنی پڕۆفایل و ئەنجامەکان
// ==========================================
function logout() {
    stopTimerAndSounds();
    stopListening();
    auth.signOut();
    window.location.reload();
}

async function loadLeaderboard() {
    const div = document.getElementById('leaderboard');
    div.innerHTML = '<div class="p-8 text-center text-amber-500"><i class="fa-solid fa-circle-notch fa-spin text-3xl"></i></div>';
    
    try {
        const usersSnap = await db.collection('users').get();
        const userPhotos = {};
        usersSnap.forEach(doc => { userPhotos[doc.id] = doc.data().photoURL || null; });

        const snap = await db.collection('answers').get();
        const scores = {}; 
        snap.docs.forEach(doc => {
            const d = doc.data();
            if(!scores[d.uid]) scores[d.uid] = { name: d.name, total: 0, uid: d.uid };
            scores[d.uid].total += d.score;
        });

        const sorted = Object.values(scores).sort((a,b) => b.total - a.total);
        div.innerHTML = '';
        if(sorted.length === 0) {
            div.innerHTML = '<p class="text-center text-slate-500 p-6">هیچ ئەنجامێک نییە</p>';
            return;
        }

        sorted.forEach((p, i) => {
            let rankClass = "bg-white/5 border-white/5 text-slate-300";
            let rankIcon = `<span class="font-bold w-8 text-center text-lg">${i+1}</span>`;
            if(i===0) { 
                rankClass = "bg-gradient-to-r from-yellow-500/20 to-amber-600/10 border-amber-500/40 shadow-[0_0_15px_rgba(251,191,36,0.1)]";
                rankIcon = '<i class="fa-solid fa-crown text-amber-400 text-2xl drop-shadow"></i>';
            }
            if(i===1) { rankClass = "bg-white/10 border-white/20"; rankIcon = '<i class="fa-solid fa-medal text-gray-300 text-xl"></i>'; }
            if(i===2) { rankClass = "bg-orange-900/20 border-orange-500/20"; rankIcon = '<i class="fa-solid fa-medal text-orange-400 text-xl"></i>'; }

            const photoSrc = userPhotos[p.uid];
            let avatarHTML = photoSrc 
                ? `<img src="${photoSrc}" class="w-10 h-10 rounded-full object-cover border-2 border-white/10 shadow-sm">`
                : `<div class="w-10 h-10 rounded-full bg-slate-700 flex items-center justify-center text-slate-400 border border-white/10"><i class="fa-solid fa-user"></i></div>`;

            const row = document.createElement('div');
            row.className = `p-4 flex justify-between items-center transition hover:bg-white/5 ${rankClass}`;
            row.innerHTML = `
                <div class="flex items-center gap-4">
                    <div class="w-8 flex justify-center">${rankIcon}</div>
                    ${avatarHTML}
                    <span class="font-bold text-white text-lg truncate max-w-[130px]">${p.name}</span>
                </div>
                <span class="bg-black/40 text-white px-3 py-1 rounded-lg font-mono font-bold border border-white/10">${p.total}</span>
            `;
            div.appendChild(row);
        });
    } catch (error) { console.error(error); }
}

function showView(id) {
    ['view-login', 'view-lobby', 'view-quiz', 'view-results'].forEach(v => {
        const el = document.getElementById(v);
        if(el) el.classList.add('hidden');
    });
    const target = document.getElementById(id);
    if(target) target.classList.remove('hidden');
}

// Profile Functions
function openProfileModal() {
    const m = document.getElementById('profile-modal');
    if(m) {
        m.classList.remove('hidden');
        m.style.display = "flex"; 
    }
}
function closeProfileModal() {
    const m = document.getElementById('profile-modal');
    if(m) {
        m.classList.add('hidden');
        m.style.display = "none";
    }
}
async function saveProfile() {
    const newName = document.getElementById('edit-name-input').value;
    const fileInput = document.getElementById('file-input');
    const btn = document.getElementById('btn-save-profile');
    if (!newName.trim()) return alert("تکایە ناوێک بنووسە!");
    btn.innerHTML = '...'; btn.disabled = true;
    try {
        let photoURL = null;
        if (fileInput.files.length > 0) {
            const formData = new FormData();
            formData.append("image", fileInput.files[0]);
            const response = await fetch("https://api.imgbb.com/1/upload?key=d53055eddf836dfa9f88bbb63e91adc0", { method: "POST", body: formData });
            const data = await response.json();
            photoURL = data.data.url;
        }
        const updateData = { name: newName };
        if (photoURL) updateData.photoURL = photoURL;
        await db.collection('users').doc(currentUser.uid).set(updateData, { merge: true });
        updateUI(newName, photoURL);
        closeProfileModal();
        alert("سەیڤ کرا");
    } catch (e) { alert(e.message); } finally { btn.innerHTML = 'سەیڤکردن'; btn.disabled = false; }
}
function updateUI(name, photoURL) {
    if(name && document.getElementById('display-name')) document.getElementById('display-name').innerText = name;
    if (photoURL) {
        const hAvatar = document.getElementById('header-avatar');
        const hIcon = document.getElementById('header-icon');
        const lAvatar = document.getElementById('lobby-avatar');
        const lIcon = document.getElementById('lobby-icon');
        if(hAvatar) { hAvatar.src = photoURL; hAvatar.classList.remove('hidden'); }
        if(hIcon) hIcon.classList.add('hidden');
        if(lAvatar) { lAvatar.src = photoURL; lAvatar.classList.remove('hidden'); }
        if(lIcon) lIcon.classList.add('hidden');
    }
}

// ==========================================
// ٦. چوونەژوورەوە (Login) - چاککراو بۆ ئەدمین
// ==========================================

function stringToHex(str) {
    let hex = '';
    for(let i=0; i<str.length; i++) {
        hex += '' + str.charCodeAt(i).toString(16);
    }
    return hex;
}

async function handleEasyLogin() {
    const usernameInput = document.getElementById('username-login');
    const passwordInput = document.getElementById('password-login');
    const btn = document.getElementById('btn-easy-login');
    const errorMsg = document.getElementById('error-msg');

    const rawInput = usernameInput.value.trim(); // ناوی یاریزان یان ئیمەیڵی ئەدمین
    const password = passwordInput.value;

    if (rawInput.length < 2) return showError("تکایە ناوێکی گونجاو بنووسە");
    if (password.length < 6) return showError("پاسۆرد دەبێت لایەنی کەم ٦ ژمارە یان پیت بێت");

    // >>>>> جیاکردنەوەی ئەدمین و یاریزان <<<<<
    let finalEmail = "";
    
    if (rawInput.includes('@')) {
        // ئەگەر (@)ی تێدابوو، واتە ئەدمینە و ئیمەیڵی خۆی نووسیوە
        finalEmail = rawInput; 
    } else {
        // ئەگەر نا، واتە یاریزانە و ناوی نووسیوە -> دەیکەین بە Hex
        const safeHexName = stringToHex(rawInput);
        finalEmail = `${safeHexName}@familyquiz.com`; 
    }

    const originalBtnText = btn.innerHTML;
    btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> چاوەڕێبە...';
    btn.disabled = true;
    errorMsg.classList.add('hidden');

    try {
        await auth.signInWithEmailAndPassword(finalEmail, password);

        keepScreenOn();
        
        // تەنها ئەگەر یاریزان بوو (ئیمەیڵی ئەدمین نەبوو) ناوی خەزن دەکەین
        if (!rawInput.includes('@')) {
            localStorage.setItem('locked_username', rawInput);
        }
        
    } catch (loginError) {
        
        // تێبینی: ئێمە نامانەوێت بۆ ئەدمین ئەکاونت دروست بکەین بە هەڵە.
        // بۆیە ئەگەر (@)ی تێدابوو، تەنها هەڵە نیشان دەدەین.
        if (rawInput.includes('@')) {
             showError("ئیمەیڵ یان پاسۆردی ئەدمین هەڵەیە!");
             resetButton();
             return;
        }

        // بەشی یاریزانەکان (دروستکردنی ئەکاونت ئەگەر نەبوو)
        if (loginError.code === 'auth/user-not-found' || 
            loginError.code === 'auth/invalid-credential' || 
            loginError.code === 'auth/wrong-password' || 
            loginError.code === 'auth/invalid-login-credentials') {
            
            try {
                const cred = await auth.createUserWithEmailAndPassword(finalEmail, password);
                
                await db.collection('users').doc(cred.user.uid).set({
                    name: rawInput, 
                    email: finalEmail,
                    createdAt: firebase.firestore.FieldValue.serverTimestamp()
                });

                await cred.user.updateProfile({ displayName: rawInput });
                localStorage.setItem('locked_username', rawInput);

            } catch (createError) {
                if (createError.code === 'auth/email-already-in-use') {
                    showError("ئەم ناوە تۆمارکراوە، بەڵام پاسۆردەکە هەڵەیە!");
                } else {
                    showError("هەڵە لە دروستکردن: " + createError.message);
                }
                resetButton();
            }
        } else {
            showError("هەڵە: " + loginError.message);
            resetButton();
        }
    }

    function resetButton() {
        btn.innerHTML = originalBtnText;
        btn.disabled = false;
    }

    function showError(msg) {
        errorMsg.innerText = msg;
        errorMsg.classList.remove('hidden');
        errorMsg.classList.add('text-red-400');
    }
}

// ئەم کۆدە زیاد بکە بۆ کۆتایی app.js
function previewImage(input) {
    if (input.files && input.files[0]) {
        const reader = new FileReader();

        reader.onload = function(e) {
            // دیاریکردنی ئەلیمنتەکان
            const preview = document.getElementById('preview-avatar');
            const icon = document.getElementById('preview-icon');

            // دانانی وێنەکە
            preview.src = e.target.result;
            
            // لابردنی کڵاسی hidden بۆ دەرکەوتنی وێنەکە
            preview.classList.remove('hidden');
            
            // شاردنەوەی ئایکۆنی کامێراکە
            icon.classList.add('hidden');
        }

        reader.readAsDataURL(input.files[0]);
    }
}

async function keepScreenOn() {
  try {
    const wakeLock = await navigator.wakeLock.request('screen');
    console.log('Screen Wake Lock is active');
  } catch (err) {
    console.log(err.name, err.message);
  }
}
// بانگکردنی ئەمە کاتێک یاری دەستپێدەکات
// ئەمە زیاد بکە بۆ کۆتایی app.js
function startHeartbeat() {
    // دەستبەجێ یەکەم جار کاتەکە دەنێرێت
    if (currentUser) {
        db.collection('users').doc(currentUser.uid).update({
            lastSeen: firebase.firestore.FieldValue.serverTimestamp()
        });
    }

    // دواتر هەموو ١٠ چرکە جارێک نوێی دەکاتەوە
    setInterval(() => {
        if (currentUser) {
            db.collection('users').doc(currentUser.uid).update({
                lastSeen: firebase.firestore.FieldValue.serverTimestamp()
            }).catch(err => {
                // ئەگەر یاریزانەکە سڕایەوە، دەریدەکەین
                if (err.code === 'not-found') {
                    location.reload();
                }
            });
        }
    }, 60000);
}